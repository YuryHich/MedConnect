import { createContext, useContext, useEffect, useState } from 'react';
import { fetchConfig } from '../api';

// Значения по умолчанию совпадают с server/config/validation.txt и действуют, пока не пришёл ответ
const DEFAULTS = {
  limits: {
    MAX_EMAIL: 254, MIN_PASSWORD: 8, MAX_PASSWORD: 72, MAX_FULL_NAME: 120, MAX_SPECIALTY: 80,
    MAX_ABOUT: 2000, MAX_CITY: 60, MIN_EXPERIENCE: 0, MAX_EXPERIENCE: 70, MIN_PRICE: 0, MAX_PRICE: 10000,
    MIN_RATING: 1, MAX_RATING: 5, MAX_COMMENT: 1000, MAX_CHAT_MESSAGE: 1000, BOOKING_DAYS_AHEAD: 90,
    SLOT_MINUTES: 30, MIN_CONSULTATION_MINUTES: 15, MAX_CONSULTATION_MINUTES: 120, MIN_WORKDAY_MINUTES: 30,
    MAIL_RESEND_SECONDS: 60, SYNC_POLL_MS: 4000, QUERY_MAX: 80,
  },
  booking: null,
};

const ConfigContext = createContext(DEFAULTS);

export function ConfigProvider({ children }) {
  const [config, setConfig] = useState(DEFAULTS);

  useEffect(() => {
    fetchConfig()
      .then((remote) => setConfig({ ...remote, limits: { ...DEFAULTS.limits, ...remote.limits } }))
      .catch(() => {});
  }, []);

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
}

export const useConfig = () => useContext(ConfigContext);
export const useLimits = () => useContext(ConfigContext).limits;
