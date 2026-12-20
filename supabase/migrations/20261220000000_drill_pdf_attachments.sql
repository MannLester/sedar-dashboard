-- Safety drill evidence may be a PDF report as well as a photo, so the shared
-- fleet attachment bucket accepts application/pdf alongside the existing image
-- types (file size limit stays 3 MB).
update storage.buckets
set allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif','application/pdf']
where id = 'fleet-certificates';
