import { StatusView } from '@/components/StatusView'

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return (
    <>
      <p className="eyebrow">Video request</p>
      <h1>Generation status</h1>
      <p className="lede">Refresh or return later to check the same request.</p>
      <StatusView id={id} />
    </>
  )
}
