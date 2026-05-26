import { useState, useRef } from 'react';
import { motion, useMotionValue, useTransform, useSpring, AnimatePresence } from 'framer-motion';
import { DOCK_LINKS } from '../data/siteConfig';
import { BOOT } from '../animations';
import Icon from './Icon';

const DOCK_ITEMS = [
  {
    id: 'github',
    label: 'GitHub',
    iconName: 'github',
    iconSize: 24,
    colorClass: 'dock-icon--github',
    href: DOCK_LINKS.github,
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    iconName: 'linkedin',
    iconSize: 22,
    colorClass: 'dock-icon--linkedin',
    href: DOCK_LINKS.linkedin,
  },
  {
    id: 'email',
    label: 'Email',
    iconName: 'email',
    iconSize: 22,
    colorClass: 'dock-icon--email',
    href: DOCK_LINKS.email,
  },
];

function DockItem({ item, mouseX, index }) {
  const ref = useRef(null);
  const [hovered, setHovered] = useState(false);

  const distance = useMotionValue(200);

  const widthSync = useTransform(distance, [-150, 0, 150], [50, 75, 50]);
  const width = useSpring(widthSync, { mass: 0.1, stiffness: 150, damping: 12 });

  const handleMouseMove = () => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const centerX = rect.x + rect.width / 2;
    distance.set(mouseX.get() - centerX);
  };

  return (
    <motion.a
      ref={ref}
      href={item.href}
      target="_blank"
      rel="noopener noreferrer"
      className="dock-item"
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        distance.set(200);
      }}
      initial={{ y: 80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{
        type: 'spring',
        stiffness: 200,
        damping: 15,
        delay: BOOT.dockItemBase + index * BOOT.dockItemStagger,
      }}
    >
      <AnimatePresence>
        {hovered && (
          <motion.div
            className="dock-tooltip"
            initial={{ opacity: 0, y: 8, scale: 0.8 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
          >
            {item.label}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div className={`dock-icon ${item.colorClass}`} style={{ width, height: width }}>
        <Icon name={item.iconName} size={item.iconSize} style={{ color: 'white' }} />
      </motion.div>
      <div className="dock-dot" />
    </motion.a>
  );
}

export default function Dock() {
  const mouseX = useMotionValue(200);

  return (
    <motion.div
      className="dock-wrapper"
      onMouseMove={(e) => mouseX.set(e.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
    >
      <div className="dock">
        {DOCK_ITEMS.map((item, i) => (
          <DockItem key={item.id} item={item} mouseX={mouseX} index={i} />
        ))}
      </div>
    </motion.div>
  );
}
