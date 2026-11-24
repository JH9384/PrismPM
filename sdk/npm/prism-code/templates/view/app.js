// The starter page's behaviour. The model decides every answer; this file only shows them.
import { invoke } from './prism.js';

const form = document.getElementById('composer');
const input = document.getElementById('request');
const send = document.getElementById('send');
const log = document.getElementById('log');
const intro = document.getElementById('intro');

const grow = () => {
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
};

function turn(text) {
  const item = document.createElement('li');
  item.className = 'turn';
  const ask = document.createElement('div');
  ask.className = 'ask';
  ask.textContent = text;
  const answer = document.createElement('div');
  answer.className = 'answer pending';
  answer.textContent = 'Thinking…';
  item.append(ask, answer);
  log.append(item);
  item.scrollIntoView({ block: 'end', behavior: 'smooth' });
  return answer;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = input.value;
  if (text.trim() === '' || send.disabled) return;
  intro.hidden = true;
  input.value = '';
  grow();
  send.disabled = true;
  const answer = turn(text);
  try {
    answer.textContent = await invoke(text);
    answer.classList.remove('pending');
  } catch (error) {
    answer.textContent = error.message;
    answer.classList.replace('pending', 'error');
  } finally {
    send.disabled = false;
    input.focus();
  }
});

input.addEventListener('input', grow);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});
input.focus();
