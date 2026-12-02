import {useCallback, useEffect, useRef, useState} from 'react';
import {applyReaction, type CommunitySummary, type EmojiId} from '../domain/community';
import {loungeErrorMessage, type LoungeRepository} from '../infrastructure/loungeRepository';

export interface CommunityEntry {summary?: CommunitySummary; loading?: boolean; pending?: boolean; error?: string}
export function useLoungeCommunity(repository: LoungeRepository) {
  const [entries,setEntries] = useState<Record<string,CommunityEntry>>({});
  const tokens = useRef<Record<string,number>>({});
  const sequence = useRef(0);
  const locks = useRef(new Set<string>());
  // The reaction each locked post is showing before the server confirms it.
  const shown = useRef<Record<string,{emoji:EmojiId;active:boolean}>>({});
  const mounted = useRef(true);
  const currentEntries=useRef(entries);
  currentEntries.current=entries;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;tokens.current={};};},[]);
  const next = (id:string) => tokens.current[id]=++sequence.current;
  const load = useCallback(async (ids:string[],quiet=false,canApply:()=>boolean=()=>true)=>{
    const requested = [...new Set(ids)].filter(id=>!locks.current.has(id) &&
      (!quiet || (currentEntries.current[id]?.summary && !currentEntries.current[id]?.loading)));
    if (!requested.length) return;
    const current = new Map(requested.map(id=>[id,next(id)]));
    if(!quiet) setEntries(previous=>{
      const result={...previous};for(const id of requested) result[id]={...result[id],pending:false,loading:true,error:''};return result;
    });
    // Publication pages contain 12 IDs; explicitly bound batches for other callers.
    for(let offset=0;offset<requested.length;offset+=24) {
      const batch=requested.slice(offset,offset+24);
      try {
        const summaries=await repository.getCommunity(batch);
        if (!mounted.current || !canApply()) return;
        setEntries(previous=>{
          const result={...previous};
          for(const id of batch) if(tokens.current[id]===current.get(id)) {
            const summary=summaries.find(s=>s.postId===id);
            if(summary) result[id]=quiet && JSON.stringify(previous[id]?.summary)===JSON.stringify(summary) && !previous[id]?.error
              ? previous[id] : {summary};
            else if(!quiet) result[id]={error:'삭제되었거나 더 이상 볼 수 없는 게시물이에요.'};
          }
          return result;
        });
      } catch(error) {
        if (!mounted.current || quiet) return;
        setEntries(previous=>{
          const result={...previous};for(const id of batch) if(tokens.current[id]===current.get(id)) result[id]={...result[id],loading:false,error:loungeErrorMessage(error)};return result;
        });
      }
    }
  },[repository]);
  const accept = useCallback((summary:CommunitySummary)=>{
    next(summary.postId);
    if (!mounted.current) return;
    const reaction=shown.current[summary.postId];
    setEntries(previous=>({...previous,[summary.postId]:{summary:reaction?applyReaction(summary,reaction.emoji,reaction.active):summary,
      pending:locks.current.has(summary.postId)}}));
    // A delayed comment response can also arrive after a newer reaction response.
    // Read after it settles; an in-flight reaction performs its own final read.
    if(!locks.current.has(summary.postId)) void load([summary.postId]);
  },[load]);
  const react = useCallback(async (postId:string,emoji:EmojiId,active:boolean) => {
    if (locks.current.has(postId)) return false;
    locks.current.add(postId); const token=next(postId);
    const base=currentEntries.current[postId]?.summary;
    shown.current[postId]={emoji,active};
    let reconcile=false,failure='';
    // Show the pressed emoji now; the server summary replaces it or the old one returns on failure.
    setEntries(previous=>{
      const entry=previous[postId];
      return {...previous,[postId]:{...entry,summary:entry?.summary && applyReaction(entry.summary,emoji,active),pending:true,error:''}};
    });
    try {
      const result=await repository.setReaction(postId,emoji,active);
      if (!mounted.current) return false;
      if (tokens.current[postId]!==token) {
        // A comment may have committed before or after this reaction. Neither
        // response order nor the two summaries can establish the final state.
        reconcile=true;
        return result.status==='saved';
      }
      setEntries(previous=>({...previous,[postId]:{summary:result.summary,
        error:result.status==='reaction-limit'?'이미 8가지 이모지가 있어요. 표시된 이모지에 공감해 주세요.':''}}));
      return result.status==='saved';
    } catch(error) {
      failure=loungeErrorMessage(error);
      reconcile=mounted.current && tokens.current[postId]!==token;
      if (mounted.current && tokens.current[postId]===token) setEntries(previous=>({...previous,[postId]:{...previous[postId],summary:base,pending:false,error:failure}}));
      return false;
    } finally {
      delete shown.current[postId];
      locks.current.delete(postId);
      if(reconcile && mounted.current) {
        await load([postId]);
        if(failure && mounted.current) setEntries(previous=>previous[postId]?.summary?{...previous,[postId]:{...previous[postId],error:failure}}:previous);
      }
    }
  },[repository,load]);
  return {entries,load,accept,react};
}
