import { getUser } from "@/lib/auth";
import styles from "./UserBadge.module.css";

/** Top-right of the host's pages: Google profile photo plus a sign-out link. */
export async function UserBadge({ children }: { children?: React.ReactNode }) {
  const user = await getUser();
  if (!user) return null;
  return (
    <div className={styles.badge}>
      {children}
      <a href="/api/auth/logout">Sign out</a>
      {user.picture ? (
        // Google's avatar CDN rejects some referrers, so don't send one.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.avatar} src={user.picture} alt={user.name} title={user.name} referrerPolicy="no-referrer" width={40} height={40} />
      ) : (
        <span className={styles.initial} title={user.name} aria-label={user.name}>{user.name.charAt(0)}</span>
      )}
    </div>
  );
}
