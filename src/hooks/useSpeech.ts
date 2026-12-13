import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Dictado por voz con la Web Speech API (Chrome Android, Safari iOS 14.5+,
 * Edge, Chrome escritorio). Si el navegador no la ofrece o el usuario niega
 * el micrófono, `supported`/`error` lo indican y la UI ofrece el dictado del
 * teclado del celular como alternativa.
 */

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

type RecognitionCtor = new () => RecognitionLike;

function getCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Permiso de micrófono denegado. Actívalo en los ajustes del navegador o usa el dictado del teclado.',
  'service-not-allowed': 'Tu navegador no permite el reconocimiento de voz aquí. Usa el micrófono del teclado del celular.',
  'no-speech': 'No escuché nada. Intenta de nuevo, más cerca del micrófono.',
  'audio-capture': 'No se encontró un micrófono disponible.',
  network: 'El reconocimiento de voz necesita conexión. Escribe el movimiento y se guardará igual.',
};

export function useSpeech(onFinal: (text: string) => void) {
  const [supported] = useState(() => typeof window !== 'undefined' && getCtor() !== null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<RecognitionLike | null>(null);
  const finalRef = useRef(onFinal);
  finalRef.current = onFinal;

  const start = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) {
      setError('Este navegador no tiene reconocimiento de voz. Usa el micrófono del teclado del celular.');
      return;
    }
    setError(null);
    setInterim('');
    const r = new Ctor();
    r.lang = 'es-CO';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    let finalText = '';
    r.onresult = (e) => {
      let text = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else text += res[0].transcript;
      }
      setInterim(finalText + text);
    };
    r.onerror = (e) => {
      if (e.error !== 'aborted') setError(ERRORS[e.error] ?? `Error de voz: ${e.error}`);
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      if (finalText.trim()) finalRef.current(finalText.trim());
    };
    rec.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setError('No se pudo iniciar el micrófono.');
    }
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);

  useEffect(() => () => rec.current?.abort(), []);

  return { supported, listening, interim, error, start, stop };
}

/** Respuesta hablada, breve y natural (modo voz). */
export function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-CO';
  u.rate = 1.04;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('es'));
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}
