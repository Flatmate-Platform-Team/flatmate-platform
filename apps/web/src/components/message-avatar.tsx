import { avatarSrc } from "../lib/avatar";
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

      aria-hidden="true"
    >
      {url ? (
        <img className="ft-face" loading="lazy" decoding="async" alt="" src={avatarSrc(url)} />
      ) : (
        name.trim().charAt(0).toUpperCase()
      )}
    </span>
  );
}
