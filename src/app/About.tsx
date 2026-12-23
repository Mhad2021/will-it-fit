// How the page works, for whoever wonders what runs where.

import { useEffect, useRef } from 'react';
import type { Desk } from '../desk/desk.ts';
import { SDK_URL, SOURCE_URL } from './site.ts';

export interface AboutProps {
  open: boolean;
  // Where the mover's desk runs, which the page must not claim more of than is true.
  desk: Desk['where'];
  onClose: () => void;
}

export function About({ open, desk, onClose }: AboutProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [open]);
  if (!open) {
    return null;
  }
  return (
    <dialog ref={ref} className="about" aria-labelledby="about-title" onClose={onClose}>
      <h2 id="about-title">Your AI, their truck</h2>
      <p>
        You talk to your own AI. <a href={SDK_URL}>AI Connect</a> by TensorPass runs this chat on the ChatGPT, Claude or
        Gemini account you already have, so the mover holds no AI key and pays for no answer.
      </p>
      <p>
        Your AI acts on the page through eight tools. It says what goes on the truck, and a packer written for this page
        decides where each thing stands. When you ask how it looks, the page takes a picture and sends it to your AI.
      </p>
      <p>
        Your AI is trusted exactly as much as you are. {desk === 'server'
          ? 'The mover’s server works the load and the price out again'
          : 'The mover’s desk works the price out, which on this copy of the page runs in the page itself, with no server'},
        a booking needs your click, and a discount needs the dispatcher’s.
      </p>
      <p>The mover is made up and its rates are examples. <a href={SOURCE_URL}>Read the source</a>.</p>
      <button type="button" onClick={() => ref.current?.close()}>Back to the truck</button>
    </dialog>
  );
}
