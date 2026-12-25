import { render } from 'preact';
import './style.css'; // 建一个空的 style.css 即可

function App() {
    return <h1>Hello SearcherTool!</h1>;
}

render(<App />, document.getElementById('app')!);