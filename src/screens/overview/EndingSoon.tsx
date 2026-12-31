import type { Banner, Game } from '../../domain/types';
import { formatDateTime, timeLeft } from '../../domain/time';
import styles from './Overview.module.css';

export function EndingSoon({ banners, games }: { banners: Banner[]; games: Game[] }) {
  return (
    <section className={styles.ending}>
      <h2>Ending soon</h2>
      {banners.length === 0 && <p>No banners are running.</p>}
      <ul>
        {banners.slice(0, 4).map((banner) => {
          const { amount, unit } = timeLeft(banner.endsAt);
          const urgent = !unit.startsWith('day') || amount < 3;
          return (
            <li key={`${banner.gameId}/${banner.id}`}>
              <span className={urgent ? `${styles.left} ${styles.urgent}` : styles.left}><b>{amount}</b>{unit}</span>
              <span>
                <b>{banner.name}</b>
                <span className="muted">
                  {games.find((game) => game.id === banner.gameId)?.name}. {formatDateTime(banner.endsAt)} your time
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
