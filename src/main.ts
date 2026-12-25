import '@/ui/styles.css';
import { installGreeting } from '@/features/greeting/greeting';
import { App } from '@/app/App';
import { installDebugApi } from '@/app/debug';

const root = document.getElementById('ui-root');

if (!root) {
  throw new Error('Missing #ui-root element.');
}

const app = new App(root);
app.start();
installGreeting();
installDebugApi(app);
