import { getInitialStorefrontData } from '@/lib/server/storefrontData';
import { StorefrontAppClient } from '@/components/StorefrontAppClient';

export const dynamic = 'force-dynamic';

export default async function StorefrontHomePage() {
  const initialData = await getInitialStorefrontData();

  return (
    <StorefrontAppClient
      initialConfig={initialData.config}
      initialProducts={initialData.products}
      initialCategories={initialData.categories}
      initialSource={initialData.source}
    />
  );
}
