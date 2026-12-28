import styles from './ArcynoxCredit.module.css';

interface ArcynoxCreditProps {
  /** Dominio del sitio donde se muestra, para medir las visitas. Ej: "empero.com.ar" */
  site: string;
  className?: string;
}

export function ArcynoxCredit({ site, className = '' }: ArcynoxCreditProps) {
  const params = new URLSearchParams({
    utm_source: site,
    utm_medium: 'referral',
    utm_campaign: 'footer_credit',
  });

  return (
    <a
      href={`https://www.arcynox.com.ar/?${params}`}
      target="_blank"
      rel="noopener"
      className={`${styles.credit} ${className}`}
    >
      <span>Desarrollado por</span>
      <span className={styles.brand}>
        <span className={styles.logo}>
          <img src="/arcynox-logo.webp" alt="" width={24} height={24} />
        </span>
        <span className={styles.name}>Arcynox</span>
      </span>
    </a>
  );
}
