import { ListingForm } from "../../../../components/listing-form";

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListingForm id={id} />;
}
