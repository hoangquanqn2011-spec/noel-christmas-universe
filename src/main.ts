import '@/ui/styles.css';
import { App } from '@/app/App';
import { installDebugApi } from '@/app/debug';
import { registerServiceWorker } from '@/app/register-sw';

const root = document.getElementById('ui-root');

if (!root) {
  throw new Error('Missing #ui-root element.');
}

const app = new App(root);
app.start();
installDebugApi(app);
registerServiceWorker();
