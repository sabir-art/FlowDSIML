import { Sk } from '../../components/Skeleton';

/** Page Centre pendant la lecture : les deux colonnes et leurs cartes, sans aucun champ. */
export function CenterSkeleton() {
  return (
    <div className="cfg14-sk" data-skeleton="">
      <div className="col">
        {[1, 2, 3].map((k) => (
          <div className="fd-card" key={k}>
            <Sk w="35%" h={20} />
            <Sk w="70%" h={12} />
            <Sk w="100%" h={40} />
            <Sk w="100%" h={40} />
          </div>
        ))}
      </div>
      <div className="cfg14-side">
        <div className="fd-card">
          <Sk w="50%" h={20} />
          <Sk w="100%" h={320} />
        </div>
      </div>
    </div>
  );
}
