import Link from 'next/link'

export default async function RequestReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  return (
    <section className="requestReceipt">
      <p className="eyebrow">Request submitted</p>
      <h1>Your generation has been accepted.</h1>
      <p className="lede">The request now has its own stable URL and identifier.</p>
      <div className="receiptCard">
        <span>Request ID</span>
        <strong>{id}</strong>
      </div>
      <Link className="textLink" href="/">Create another request</Link>
    </section>
  )
}
