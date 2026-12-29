// Put `insert` where the caret is in a text field (or over the selection) and
// hand the focus back to it. Returns the new text, or the old one if it would
// be longer than the field allows.
export function insertAtCaret(field, insert) {
  const { value, selectionStart: start, selectionEnd: end, maxLength } = field;
  const next = value.slice(0, start) + insert + value.slice(end);
  if (maxLength >= 0 && next.length > maxLength) return value;
  requestAnimationFrame(() => {
    field.focus();
    field.setSelectionRange(start + insert.length, start + insert.length);
  });
  return next;
}
