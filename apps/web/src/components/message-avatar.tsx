export function MessageAvatar({
  name,
  url,
  large = false,
}: {
  name: string;
  url: string | null | undefined;
  large?: boolean;
}) {
  return (
    <span
      className={"message-avatar" + (large ? " message-avatar-large" : "")}
      style={url ? { backgroundImage: "url(" + JSON.stringify(url) + ")" } : undefined}
      aria-hidden="true"
    >
      {!url ? name.trim().charAt(0).toUpperCase() : null}
    </span>
  );
}
