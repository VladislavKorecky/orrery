import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';

const target = document.getElementById('app');
if (!target) throw new Error('The page has no #app element');
mount(App, { target });

// Whether someone finds their way with the Tab key, and needs to see where they are
const { dataset } = document.documentElement;
addEventListener('keydown', ({ key }) => {
  if (key === 'Tab') dataset.keys = '';
});
addEventListener('pointerdown', () => delete dataset.keys);
