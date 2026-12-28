import {useEffect, useState} from 'react';

export function usePwa() {
  const [prompt, setPrompt] = useState(null);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  useEffect(() => {
    function capture(e) { e.preventDefault(); setPrompt(e); }
    window.addEventListener('beforeinstallprompt', capture);
    if ('serviceWorker' in navigator) {
      let changing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (changing) return;
        changing = true;
        location.reload();
      });
      navigator.serviceWorker.register('/app/sw.js', {scope:'/app/', updateViaCache:'none'})
        .catch(e => console.warn('离线支持不可用', e.message));
    }
    return () => window.removeEventListener('beforeinstallprompt', capture);
  }, []);
  return {standalone, install: !standalone && prompt ? async () => {
    await prompt.prompt(); await prompt.userChoice; setPrompt(null);
  } : null};
}
