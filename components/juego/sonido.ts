"use client";

import { useCallback, useMemo, useRef, useState } from "react";

type Motor = {
  ctx: AudioContext | null;
  zumbido: { osc: OscillatorNode; gan: GainNode } | null;
  ultimo: number;
};

/**
 * Sonidos del juego hechos con Web Audio, sin archivos: el zumbido de la máquina mientras se
 * corta, el tijeretazo, el raspado de la navaja y una campanita cuando una parte queda lista. Se pueden apagar; el audio arranca con el
 * primer toque (los navegadores no dejan sonar antes).
 */
export function useSonido() {
  const [activo, setActivo] = useState(true);
  const motor = useRef<Motor>({ ctx: null, zumbido: null, ultimo: 0 });

  const audio = useCallback((): AudioContext | null => {
    if (!activo || typeof window === "undefined" || !("AudioContext" in window)) return null;
    const m = motor.current;
    m.ctx ??= new AudioContext();
    if (m.ctx.state === "suspended") void m.ctx.resume();
    return m.ctx;
  }, [activo]);

  /** Ráfaga corta de ruido filtrado: tijera o navaja. */
  const rafaga = useCallback(
    (frecuencia: number, duracion: number, volumen: number) => {
      const a = audio();
      if (!a) return;
      const m = motor.current;
      if (a.currentTime - m.ultimo < 0.07) return;
      m.ultimo = a.currentTime;
      const muestras = Math.floor(a.sampleRate * duracion);
      const buffer = a.createBuffer(1, muestras, a.sampleRate);
      const datos = buffer.getChannelData(0);
      for (let i = 0; i < muestras; i++) datos[i] = (Math.random() * 2 - 1) * (1 - i / muestras);
      const fuente = a.createBufferSource();
      fuente.buffer = buffer;
      const filtro = a.createBiquadFilter();
      filtro.type = "bandpass";
      filtro.frequency.value = frecuencia;
      filtro.Q.value = 1.4;
      const gan = a.createGain();
      gan.gain.value = volumen;
      fuente.connect(filtro).connect(gan).connect(a.destination);
      fuente.start();
    },
    [audio],
  );

  /** Dos notas cortas cuando una parte del pedido queda lista. */
  const campana = useCallback(() => {
    const a = audio();
    if (!a) return;
    [880, 1320].forEach((frecuencia, i) => {
      const osc = a.createOscillator();
      osc.type = "sine";
      osc.frequency.value = frecuencia;
      const gan = a.createGain();
      const t = a.currentTime + i * 0.09;
      gan.gain.setValueAtTime(0, t);
      gan.gain.linearRampToValueAtTime(0.12, t + 0.01);
      gan.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gan).connect(a.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }, [audio]);

  const parar = useCallback(() => {
    const m = motor.current;
    if (!m.zumbido || !m.ctx) return;
    const z = m.zumbido;
    m.zumbido = null;
    z.gan.gain.linearRampToValueAtTime(0, m.ctx.currentTime + 0.06);
    z.osc.stop(m.ctx.currentTime + 0.08);
  }, []);

  const zumbar = useCallback(
    (encender: boolean) => {
      if (!encender) return parar();
      const a = audio();
      const m = motor.current;
      if (!a || m.zumbido) return;
      const osc = a.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 118;
      const filtro = a.createBiquadFilter();
      filtro.type = "lowpass";
      filtro.frequency.value = 900;
      const gan = a.createGain();
      gan.gain.setValueAtTime(0, a.currentTime);
      gan.gain.linearRampToValueAtTime(0.045, a.currentTime + 0.04);
      osc.connect(filtro).connect(gan).connect(a.destination);
      osc.start();
      m.zumbido = { osc, gan };
    },
    [audio, parar],
  );

  return useMemo(
    () => ({
      activo,
      alternar: () => {
        parar();
        setActivo((x) => !x);
      },
      zumbar,
      parar,
      tijeretazo: () => rafaga(4200, 0.05, 0.22),
      navaja: () => rafaga(7000, 0.08, 0.12),
      campana,
    }),
    [activo, campana, parar, rafaga, zumbar],
  );
}
