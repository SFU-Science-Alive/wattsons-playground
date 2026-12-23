// The script of /saved-projects (hello-wattson#1337), built into build/saved-projects.html by scripts/build.js.
import { createResponder, readSavedItems, toProjects } from './saved-projects';

const read = async () => toProjects(await readSavedItems(window.indexedDB));

if (window.parent !== window) {
  window.addEventListener('message', createResponder(window.parent, read));
} else {
  // Opened on its own: show what this browser holds.
  read()
    .catch(() => [])
    .then((projects) => {
      const list = document.querySelector('ul')!;
      for (const p of projects) {
        const li = document.createElement('li');
        li.textContent = `${p.title || 'Untitled'} (${new Date(p.changed).toLocaleDateString()})`;
        list.append(li);
      }
      document.querySelector('p')!.textContent =
        `Projects saved in this browser: ${projects.length}`;
    });
}
