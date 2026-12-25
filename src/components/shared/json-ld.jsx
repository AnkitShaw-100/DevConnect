// Renders a JSON-LD structured-data <script> (Milestone 13). The payload is our
// own data, but it can contain user-controlled strings (a bio, a name), so the
// closing-tag sequence is escaped to prevent breaking out of the <script>.
// No hooks or client code — usable in Server Components.
export function JsonLd({ data }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
