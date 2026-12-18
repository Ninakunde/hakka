// Starting point: draws the app into the page and connects it to storage on this device.
import { render } from 'preact';
import { App } from './ui/App';
import { idbStore } from './core/store';
import './style.css';

render(<App deps={{ store: idbStore() }} />, document.getElementById('app')!);
