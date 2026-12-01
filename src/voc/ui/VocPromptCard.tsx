import {useId, useState} from 'react';
import {Button} from '../../components/common/Button';
import {Surface} from '../../components/common/Surface';
import {dismissVocPrompt, isVocPromptDismissed} from '../domain/voc';
import './voc.css';

/** Reading window.localStorage itself can throw when storage is blocked. */
function browserStorage(): Storage | undefined {
  try {return window.localStorage;} catch {return undefined;}
}

export function VocPromptCard({userId, submitted, disabled = false, onOpen, onDismiss}: {
  userId: string;
  submitted: boolean;
  disabled?: boolean;
  /** Receives the pressed button, so the caller can return focus to it when the dialog closes. */
  onOpen(trigger: HTMLButtonElement): void;
  onDismiss?(): void;
}) {
  const titleId = useId();
  // Dismissal holds for this visit even when storage is blocked, but only for the same account.
  const [dismissedUser, setDismissedUser] = useState<string | null>(null);
  if (dismissedUser === userId || isVocPromptDismissed(browserStorage(), userId)) return null;
  return <Surface as="section" className="voc-prompt" aria-labelledby={titleId}>
    <div className="voc-prompt__text">
      <h2 id={titleId}>다음에 가장 필요한 기능을 알려주세요</h2>
      <p>{submitted ? '보내주신 의견이 반영되었어요. 언제든 수정할 수 있어요.'
        : '꾸준히 쓰시면서 아쉬웠던 점이나 필요한 기능을 10초 만에 남겨주실 수 있어요.'}</p>
    </div>
    <div className="voc-prompt__actions">
      <Button type="button" variant={submitted ? 'quiet' : 'secondary'} disabled={disabled} onClick={event => onOpen(event.currentTarget)}>
        {submitted ? '의견 수정하기' : '10초 투표하기'}
      </Button>
      <Button type="button" variant="quiet" onClick={() => {
        dismissVocPrompt(browserStorage(), userId);
        setDismissedUser(userId);
        onDismiss?.();
      }}>닫기</Button>
    </div>
  </Surface>;
}
