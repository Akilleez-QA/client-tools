# Preview a remaster in JAFFM Outpost

Compare an original object with its replacement before releasing a TRE. The catalog describes the project. A private folder on your computer supplies the gallery. A preview leaves the game installation unchanged and offers no archive download.

## Match the catalog

Choose an existing `previews[].id` or add a preview to a [signed catalog](Hosting.md#sign-a-first-release). Each entry requires `id`, `title`, `by`, `description`, a built-in `art` key such as `glacier`, `format` set to `tre` and `approximateGB`, a whole-number estimate of the archive size in GB. Reserve the ID for this preview until you replace it with a published listing. Keep file paths and media out of the catalog.

## Choose the files

Save a UTF-8 `recipe.json` beside your asset folders. Use paths relative to the recipe. Replace `terrain-upgrade` with the catalog ID and give each object a unique lowercase ID. The first object supplies the cover.

```json
{
  "schema": 1,
  "previews": [{
    "id": "terrain-upgrade",
    "subjects": [{
      "id": "rock-arch",
      "title": "Rock arch",
      "camera": [30, 12],
      "hd": {
        "mesh": "hd/arch_l0.msh",
        "materials": [{"shader": "hd/shader/arch.sht", "diffuse": "hd/texture/arch.dds"}]
      },
      "original": {
        "mesh": "base/arch_l0.msh",
        "materials": [{"shader": "base/shader/rock.sht", "diffuse": "base/texture/rock.dds"}]
      }
    }]
  }]
}
```

- Choose one complete static `.msh` at a comparable level of detail on each side. Use indexed triangle lists with UVs. Supply one HD shader and one to eight original shaders. List each distinct shader once with its MAIN texture. Preserve the referenced `shader/` and `texture/` paths beneath each folder. Use regular files without links.
- Each subject can include a `poster` WebP, a `normal` DDS referenced by the HD shader, a plain-text `note` of up to 260 characters and a `camera` pair in degrees. Yaw ranges from −360 to 360 and pitch from −89 to 89.
- To show measured build totals alongside the catalog estimate, add `inventory` beside `subjects`. Supply integer counts for `packs`, `installedBytes`, `transferBytes`, `resources` (unique paths), `meshes`, `skinned`, `textures` and `shaders`. The packer reads only selected files. Omit the inventory if you lack totals for the full build.

## Pack and open locally

Run from `web-client/` with Node.js 24+ on a POSIX system. Set `RECIPE` to your recipe path and `OUTPUT` to a new absolute directory outside the recipe folder, source checkouts and web roots. Its parent must exist. Set `SIGNED` and `PUBLIC_KEY` to your signed catalog and matching public key. The bundled catalog has no preview entries.

```sh
node outpost/studio/preview.mjs pack --recipe "$RECIPE" --out "$OUTPUT" &&
node outpost/host/serve.mjs --catalog "$SIGNED" --public-key "$PUBLIC_KEY" --local-previews "$OUTPUT"
```

Open `http://127.0.0.1:8790/outpost/#preview/terrain-upgrade` using your preview ID.

**Keep this host on loopback.** Never proxy, tunnel or forward the port. The output contains geometry, copied textures, optional posters and a local index. Keep the directory private (`0700`) and files owner-only (`0600`). Repack to a new folder and restart the host to refresh the gallery.

## Open from the Web Client

On the same computer, [connect the Web Client](Hosting.md#connect-a-local-web-client) to the signed catalog using `http://127.0.0.1:8790/outpost/v1/catalog.json` and your public key. Substitute the actual port. Open **Mods**, then **Updates** and check for updates. In **Discover**, choose the preview and select **Open local gallery**. The comparison opens in a separate tab on the gallery host. The gateway receives the listing metadata and never imports its meshes or textures.

If the catalog shows a description without models, check that you started the host with the gallery directory, that its preview ID matches the signed catalog, and that you opened the right port. Public catalogs do not serve these private files.

## Inspect the result

**Compare** opens with the original on the left and HD on the right. Drag the divider to either edge for a full view. You can also focus the slider and use the arrow keys, Home or End. **Reset** restores the camera and 50/50 split. Drag the object to rotate, scroll to zoom or Shift-drag to pan. **Wireframe** shows the HD triangles. **Texture** lets you inspect each diffuse map. **Normal map** shows the optional HD map separately. Without WebGL 2, the viewer opens the textures.

Use up to 12 subjects and 192 MiB of media in total. Each DDS can be up to 24 MiB and 4,096 pixels per side. Each WebP can be up to 3 MiB. The viewer supports static comparisons only. Verify lighting, animation and gameplay in the live game.
