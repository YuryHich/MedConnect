import { Link } from 'react-router-dom';
import { Empty } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="page">
      <Empty icon="alert" title="Страница не найдена">
        <p>Возможно, ссылка устарела.</p>
        <Link to="/doctors" className="btn btn--primary">К каталогу врачей</Link>
      </Empty>
    </div>
  );
}
