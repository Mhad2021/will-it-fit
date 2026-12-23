// Starts the page: the load it kept from before a reload, the mover's desk, the visitor's AI and the truck.

import { createRoot } from 'react-dom/client';
import { AiConnect } from '@tensorpass/aiconnect';
import '@tensorpass/aiconnect-react/styles.css';
import { connectDesk } from '../desk/desk.ts';
import { createLoadStore } from '../engine/store.ts';
import type { SavedLoad } from '../engine/store.ts';
import { App } from './App.tsx';
import './app.css';
import { arrivalOf } from './arrival.ts';
import { readKept } from './kept.ts';
import { createLens, createPictures } from './lens.ts';
import { API_BASE, SITE_KEY } from './site.ts';
import type { Film } from './Stage.tsx';

async function start(root: HTMLElement): Promise<void> {
  const store = createLoadStore(readKept() as SavedLoad | undefined);
  const desk = await connectDesk(API_BASE);
  desk.welcome(store.session);
  createRoot(root).render(
    <App client={new AiConnect({ siteKey: SITE_KEY })} store={store} desk={desk} lens={createLens()}
      pictures={createPictures()} arrival={arrivalOf(document.referrer, window.location.href)}
      film={(window as { film?: Film }).film} />,
  );
}

void start(document.getElementById('root')!);
