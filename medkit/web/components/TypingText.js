"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A reply that appears word by word, like it is being typed.
 * animate=false shows the full text at once (old messages, reloaded chats).
 */
export default function TypingText({ text = "", animate, onDone, onTick, className }) {
  const words = useRef([]);
  const [shown, setShown] = useState(animate ? 0 : Infinity);

  useEffect(() => {
    if (!animate) { setShown(Infinity); return; }
    words.current = text.split(/(\s+)/); // keep the spaces, so the text never jumps
    setShown(0);
    let n = 0;
    const t = setInterval(() => {
      n += 2; // one word and the space after it
      setShown(n);
      onTick?.();
      if (n >= words.current.length) { clearInterval(t); onDone?.(); }
    }, 50);
    return () => clearInterval(t);
  }, [text, animate]); // eslint-disable-line react-hooks/exhaustive-deps

  const typing = animate && shown < words.current.length;
  const visible = shown === Infinity ? text : words.current.slice(0, shown).join("");
  return <p className={`${className || ""}${typing ? " caret" : ""}`}>{visible}</p>;
}
