/** Keeps a loading feed card's footprint so the first page does not push the layout around. */
export function LoungeCardPlaceholder() {
  const line = <span className="lounge-placeholder">&nbsp;</span>;
  return <div className="lounge-card-placeholder" aria-hidden="true">
    <div className="lounge-card__open">
      <span className="lounge-card__meta">{line}</span>
      <span className="lounge-card__title">{line}</span>
    </div>
    <div className="lounge-allocation">
      <div className="lounge-allocation__bar" />
      <div className="lounge-allocation__groups">{line}</div>
      <div className="lounge-allocation__items"><div>{line}</div><div>{line}</div><div>{line}</div></div>
    </div>
    <div className="lounge-card-placeholder__community"><span className="lounge-placeholder lounge-placeholder--control" /></div>
  </div>;
}
