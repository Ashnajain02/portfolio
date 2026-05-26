import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { PROFILE } from '../data/siteConfig';
import { BOOT, SPRING } from '../animations';

const formatTime = (d) =>
  d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });

const formatDate = (d) =>
  d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export default function TopBar() {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <motion.div
      className="topbar"
      initial={{ y: -36 }}
      animate={{ y: 0 }}
      transition={{ ...SPRING.settle, delay: BOOT.topBar }}
    >
      <div className="topbar-left">
        <span className="topbar-name">{PROFILE.name}</span>
      </div>

      <div className="topbar-right">
        <span className="topbar-clock">{formatDate(time)}</span>
        <span className="topbar-clock">{formatTime(time)}</span>
      </div>
    </motion.div>
  );
}
