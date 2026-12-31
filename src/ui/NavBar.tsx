import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import styles from './NavBar.module.css';

/** Wraps the main screens. Outlet is React Router's <router-outlet>. Add a tab as each screen is built. */
export function NavBar() {
  return (
    <>
      <nav aria-label="Main" className={styles.nav}>
        <span className={styles.brand}><img src="/icon.svg" alt="" width="30" height="30" />Gacha Tracker</span>
        <Tab to="/" label="Overview">
          <circle cx="5" cy="5" r="2.6" /><circle cx="17" cy="5" r="2.6" />
          <circle cx="5" cy="17" r="2.6" /><circle cx="17" cy="17" r="2.6" />
        </Tab>
        <NavLink to="/log" className={styles.log}>Log pulls</NavLink>
      </nav>
      <Outlet />
    </>
  );
}

function Tab({ to, label, children }: { to: string; label: string; children: ReactNode }) {
  return (
    <NavLink to={to} end className={styles.tab}>
      <svg
        width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor"
        strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      >
        {children}
      </svg>
      {label}
    </NavLink>
  );
}
