import { render } from 'preact';
import { App } from './ui/App';
import { initState } from './ui/state';
import './ui/styles/base.css';
import './ui/styles/board.css';
import './ui/styles/screens.css';

// Dvojklepový zoom vypíná `touch-action: manipulation` v CSS. Zoom dvěma prsty záměrně
// neblokujeme – je to důležitá funkce přístupnosti.

render(<App />, document.getElementById('app')!);
initState().catch((e) => {
  console.error(e);
  document.getElementById('app')!.textContent = 'Aplikaci se nepodařilo spustit.';
});
