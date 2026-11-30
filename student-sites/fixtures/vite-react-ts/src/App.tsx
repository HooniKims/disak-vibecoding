import { useEffect, useState, lazy, Suspense } from 'react';
import logo from './logo.svg';
const About = lazy(() => import('./About'));
const base: string = import.meta.env.BASE_URL;
const route = (): string => '/' + decodeURI(location.pathname).slice(decodeURI(base).length);
export default function App() {
  const [path, setPath] = useState<string>(route());
  useEffect(() => { const back = () => setPath(route()); addEventListener('popstate', back); return () => removeEventListener('popstate', back); }, []);
  const go = (to: string) => { history.pushState(null, '', base + to.slice(1)); setPath(to); };
  return (
    <main>
      <img src={logo} alt="로고" width={48} />
      <h1 data-testid="title">빌드 성공 React+TS</h1>
      <nav><button onClick={() => go('/')}>처음</button> <button onClick={() => go('/about')}>소개</button></nav>
      {path === '/about' ? <Suspense fallback={<p>불러오는 중</p>}><About /></Suspense> : <p data-testid="home">첫 화면이에요</p>}
    </main>
  );
}
