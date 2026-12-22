"use client";

import { useEffect, useState } from "react";
import styles from "./Splash.module.css";

export function Splash() {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) return;
    const skip = () => setDone(true);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      skip();
      return;
    }
    window.addEventListener("keydown", skip);
    return () => window.removeEventListener("keydown", skip);
  }, [done]);

  if (done) return null;
  return (
    <div
      className={styles.splash}
      aria-hidden="true"
      data-testid="brand-intro"
      onClick={() => setDone(true)}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setDone(true);
      }}
    >
      <div className={styles.stage}>
        <svg viewBox="0 0 340 250" width="340" height="250" fill="none">
          <g stroke="#76dfc1" strokeOpacity=".22" className={styles.orbit}>
            <ellipse cx="170" cy="125" rx="156" ry="83" transform="rotate(-23 170 125)" />
            <ellipse cx="170" cy="125" rx="156" ry="83" transform="rotate(23 170 125)" />
            <circle cx="26" cy="185" r="4" fill="#c2ff90"/>
            <circle cx="314" cy="65" r="4" fill="#c2ff90"/>
          </g>
          <g className={styles.message}>
            <path fill="#ecfff9" d="M110 65h120q23 0 23 23v62q0 23-23 23h-77l-37 24v-24h-6q-23 0-23-23V88q0-23 23-23Z"/>
            <path stroke="#176453" strokeWidth="9" strokeLinecap="round" d="M118 101h102m-102 20h76m-76 20h46"/>
          </g>
          <g className={styles.paper}>
            <rect x="111" y="52" width="118" height="148" rx="17" fill="#308d7c" transform="rotate(-14 170 125)"/>
            <rect x="111" y="52" width="118" height="148" rx="17" fill="#86ddbf" transform="rotate(-7 170 125)"/>
            <rect x="111" y="50" width="118" height="148" rx="17" fill="#f2fff9"/>
            <path d="M134 77h48" stroke="#10584e" strokeWidth="9" strokeLinecap="round"/>
            {[104,128,152].map((y,i)=>(
              <g key={y} strokeLinecap="round" strokeLinejoin="round">
                <path d={`M154 ${y}h${i===2?26:52}`} stroke="#97c9bb" strokeWidth="6"/>
                <path className={styles.tick} style={{animationDelay:(960+i*130)+"ms"}} pathLength="1" d={`M131 ${y}l4 4 8-9`} stroke="#127562" strokeWidth="4"/>
              </g>
            ))}
            <g className={styles.seal}>
              <circle cx="221" cy="177" r="31" fill="#bdff84" stroke="#10483e" strokeWidth="5"/>
              <path d="M208 177l9 9 17-19" stroke="#123f37" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round"/>
            </g>
          </g>
        </svg>
        <div className={styles.word}>Brief<span>Ready</span></div>
        <div className={styles.line}>From client message to clear brief</div>
      </div>
      <small>Tap or press any key to skip</small>
    </div>
  );
}
