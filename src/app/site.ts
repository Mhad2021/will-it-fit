// The addresses the page links to, and the TensorPass site key its host sets at build time. The key is public: it
// turns on the free answers for a visitor without an account and the TensorPass sign in.

export const SOURCE_URL = 'https://github.com/Mhad2021/will-it-fit';
export const SDK_URL = 'https://github.com/tensorpass/aiconnect';

export const SITE_KEY: string | undefined = import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined;

// Where the mover's server answers, `/api` beside the page unless the host names another place. An empty value says
// that there is none, as on static hosting, and the page then keeps the desk itself.
export const API_BASE: string | null = (import.meta.env.VITE_API_BASE ?? '/api') || null;
