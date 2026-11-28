// Ouverture : le nom apparaît d'abord masqué ([NOM_1], c'est un nom de
// travail), puis se retourne et s'affiche en clair.

export function prepareIntro() {
  const mark = document.querySelector('.wordmark');
  if (!mark) return null;
  const mask = mark.querySelector('.wordmark__mask');
  const clear = mark.querySelector('.wordmark__clear');
  mask.style.opacity = '1';
  clear.style.opacity = '0';
  clear.style.display = 'inline-block';
  return { mark, mask, clear };
}

export function playIntro(intro, delay = 900) {
  if (!intro) return;
  const { mask, clear } = intro;
  const ease = 'cubic-bezier(0.6, 0, 0.2, 1)';
  const outAnim = mask.animate(
    [
      { opacity: 1, transform: 'translateY(-50%) rotateX(0deg)', filter: 'blur(0px)' },
      { opacity: 0, transform: 'translateY(-50%) rotateX(88deg)', filter: 'blur(2px)' },
    ],
    { duration: 420, delay, easing: ease, fill: 'forwards' },
  );
  clear.animate(
    [
      { opacity: 0, transform: 'rotateX(-88deg)', filter: 'blur(3px)' },
      { opacity: 1, transform: 'rotateX(0deg)', filter: 'blur(0px)' },
    ],
    { duration: 640, delay: delay + 360, easing: ease, fill: 'forwards' },
  ).onfinish = () => {
    clear.style.opacity = '1';
    clear.style.transform = '';
    clear.style.filter = '';
  };
  outAnim.onfinish = () => {
    mask.style.opacity = '0';
  };
}

export function skipIntro(intro) {
  if (!intro) return;
  intro.mask.style.opacity = '0';
  intro.clear.style.opacity = '1';
}
