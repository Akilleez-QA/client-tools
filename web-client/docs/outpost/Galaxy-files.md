# Galaxy files

The [Razor Crest POB](#feature/razor-crest-pob) needs files on both sides. Players need the matching models, interior, text, tables and client code. The galaxy handles deeds, ship persistence, seats and who can board. A collection can point you to the release. It cannot add a ship to a running galaxy.

## Play on Old Flurry Live

1. Open **Get client files** under **Play on Old Flurry Live**. Follow the [Old Flurry launcher instructions](https://swgoldflurry.com/getting-started#download-launcher). Install or update the full client in its own folder.
2. Close the updater and stop the Web Client. Select that patched game folder on the start page and restart with the operator's connection settings. Use a build and connection method the operator supports.
3. Ask the operator whether your galaxy offers the ship and how to obtain it. The update shown on the listing identifies one content release. The launcher may have a newer one.

An archive marked for a different galaxy can replace your registry with the wrong version. Keep the Old Flurry installation separate, even if both servers offer this ship.

## Join a home galaxy

Ask the operator for the galaxy name, version and SHA-256 of `client.json` through a trusted channel. You need the player update even on the computer hosting the galaxy.

1. Download **Client file list**, **Download TRE**, **Setup notes**, **License** and **Credits** from the matching host. If the operator distributes them directly, keep those files together.
2. Under **Check your files**, select `client.json`. Compare its fingerprint to the operator's value. Select `razor-crest-pob.tre` and choose **Verify downloaded TRE**. A matching fingerprint confirms the file you received. It cannot tell you who published it.
3. With the Web Client closed, follow the operator's load order in a dedicated copy of the installation. Keep your original files. The archive is an update to a complete client. The Web Client already includes the pilot-only launch controls in its bundled native sources.
4. Restart the Web Client. In **Mods**, open this listing, select the same `client.json` and choose **Check selected game folder**. Check all 34 resources against the file list. Resolve missing, different or unreadable files with the operator before joining. A count without the file list only checks presence.

If the archive matches but the selected folder does not, check the folder and load order first. **Missing** means the client search found no provider. **Different** means a file was found but its bytes differ from the operator’s version. **Ambiguous** indicates conflicting records for that path. **Unknown** means the checker could not establish the result. A duplicate entry elsewhere in a TOC does not affect unrelated paths.

The file check runs locally. JAFFM Outpost never installs files or changes the server. A matching installation still needs an in-game check.

## Build for your own galaxy

Use Python 3.10 or later and Node.js 24 or later. Start in `web-client/`. Choose a new private working directory outside all source, game and web roots. Review the [Old Flurry source and installation notes](https://github.com/edgewoodnm/razor-crest-pob/tree/d0996909896ddf5542f1d34ff33abd7d4c024f27) before running the builder. These shell commands fetch the revision supported by this packer.

```sh
BASE="$(mktemp -d)"
KIT="$BASE/kit"
INPUTS="$BASE/inputs"
OVERLAY="$BASE/overlay"
RELEASE="$BASE/release"
REV=d0996909896ddf5542f1d34ff33abd7d4c024f27
git clone --no-checkout https://github.com/edgewoodnm/razor-crest-pob.git "$KIT"
git -C "$KIT" restore --source="$REV" --worktree -- \
  LICENSE README.md INSTALL.md build.py formats.py art database java native
mkdir -p "$INPUTS/server" "$INPUTS/shared" "$INPUTS/client"
python3 "$KIT/build.py" --list-inputs
```

Copy the 25 listed files from the **effective** versions of your installations. Retain every path below its role directory. Use the nine compiled game server files in `server/`, six shared files in `shared/` and ten files from the client in `client/`. Take the player files from the winning archive or loose override. Client and shared copies can differ. Review the kit's required base effects and other dependencies.

Choose your own galaxy identifier, version and credit. Use a new output directory on each build.

```sh
python3 "$KIT/build.py" --inputs "$INPUTS" --out "$OVERLAY"
npm run outpost:galaxy -- pack --kit "$KIT" --inputs "$INPUTS" \
  --overlay "$OVERLAY" --out "$RELEASE" \
  --galaxy home-galaxy --version 1.0.0 --credit "Home galaxy operators"
```

Keep the release in durable private storage before closing the workspace. Compare both copies of `client.json` and review `host/receipt.json` against the actual files. Rebuild if the source installations change.

| Folder | What to do with it |
| --- | --- |
| `client/` | Give authorized players the 34-entry TRE, file list, instructions, license and credit. The legacy client patch is for maintainers of older native sources. Applying it again to this Web Client can break the build. |
| `host/` | Keep the nine server and eight shared files, Java changes, native seat patch, registrations, manifest and release receipt with the operator. Keep this folder outside public routes. |

## Stage both sides together

1. Make a consistent backup of world data, database, code, scripts, resources, mount configuration and the player release. Compare every changed path with the current winning file and look for name or ID collisions. Keep local edits when merging.
2. Merge the server and shared resources at their respective roots. Review the four Java changes and deed script under `host/java/`, build all five against your galaxy, merge `host/native/seat.patch` and rebuild the server. The optional bridge permission patch is excluded.
3. Verify all six entries in `host/database/registrations.json` with your database's supported process. The SQL text is Oracle reference material. Never apply it to PostgreSQL. Plan a saved maintenance stop before changes to a running world.
4. Configure a separate client installation. Give the new archive a unique `searchTree_00_N` entry above superseded archives and within `maxSearchPriority`. Check loose overrides, including `object_template_crc_string_table.iff` and `space_item.stf`. A loose file can mask the new archive. Merge changed tables into the winning files or rebuild the release from current inputs.
5. Build matching Solo and Multi clients from the bundled native sources. If you substitute a different source tree, port the launch controls and mod interfaces first. Check startup logs and the selected game folder. Share the player release and descriptor fingerprint only after reviewing distribution permission. See [Host player files](Hosting.md#offer-player-files-for-your-galaxy).

## Verify and recover

Use a real character on your authorized test galaxy. Check deed redemption, launch with a group without taking passengers, walking the interior, leaving and returning to the pilot chair, landing, relaunch and persistence after reconnect. Confirm normal group boarding on another ship. Record the server and player versions with the result.

If recovery is needed, stop new grants. Preserve definitions for saved ships, deeds and control devices until you migrate them or restore the complete matching backup. Rolling back only the player files can leave characters with unusable objects.

Credit the **Old Flurry Development Team**. Keep the original license and notices, identify modifications and follow the strictly noncommercial terms. Check permission separately for base game files and third-party content.
