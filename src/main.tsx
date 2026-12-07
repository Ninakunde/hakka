import { render } from 'preact';
import { App } from './ui/App';
import { idbStore } from './core/store';
import './style.css';

render(<App deps={{ store: idbStore() }} />, document.getElementById('app')!);
