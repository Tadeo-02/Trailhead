# Docs & Files

All rules on this page are built unless marked **not built yet**.

- Items are docs (Markdown, up to 200,000 characters), uploaded files, or links to outside files. They sit in
  nested folders, or at the top.
- Uploads are stored on disk at `UPLOADS_DIR/<projectId>/<itemId>`, outside the database. Deleting an item, a
  folder or the project also removes its files from disk.
- Deleting a folder deletes everything inside it.
- One upload is at most 100 MB. The production server needs `BODY_SIZE_LIMIT` at least that big.
- Links must be http(s); `https://` is added when no scheme is given. A link without a title is named after where
  it points ("Google Sheets", "Figma").
- Only safe image types get a thumbnail (never SVG). Files that could run script on Trailhead's origin (HTML, SVG
  and other types not known to be safe) download instead of opening in the tab.
- Agents can read a doc, a link, or an uploaded text file's contents, and can create and update docs. They can't
  upload or delete.
