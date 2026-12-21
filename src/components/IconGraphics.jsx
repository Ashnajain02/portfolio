/** Colored by a `folder--<color>` class on a parent. */
export function FolderGraphic() {
  return (
    <div className="folder-icon-graphic">
      <div className="folder-tab" />
      <div className="folder-body" />
    </div>
  );
}

export function PdfGraphic() {
  return (
    <div className="pdf-icon-graphic">
      <div className="pdf-icon-page">
        <div className="pdf-icon-fold" />
        <div className="pdf-icon-lines">
          <div />
          <div />
          <div />
          <div />
        </div>
        <div className="pdf-icon-badge">PDF</div>
      </div>
    </div>
  );
}
