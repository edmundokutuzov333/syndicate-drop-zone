# CAMPING V3 kit integration

This directory records the supplied Studio 3D kit as a compatibility layer on top of the existing CAMPING runtime.

## Active in the current renderer

- The canonical Camping GLB now reproduces the supplied creative-studio reference image. It opens to the interior, uses the flat caniço roof, and retains the existing first-person controller, access flow, collisions, scene navigation and interactive panels.
- The canonical/high model is verified as GLB 2.0 with KTX2/Basis textures, Meshopt compression, UV0/UV1, PBR normal maps, 62 draw primitives, and all 17 artist slots. Mid/low tiers are published through the public model manifest.
- The source Blender project accompanies this delivery; the repository also stores its raw export at `art/source/xoyens-studio.raw.glb` and the optimized, hash-addressed web tiers.


- CampingStudioEngine keeps the current GLB, camera controller, collisions, 808 access reducer, room transitions, branded assets, portrait binding, and all userData.interactionId contracts.
- A live CanvasTexture now replaces the visual content of the existing studio.imac-screen mesh. Its track title is read from the existing frequency singleton. The movement on screen is an interface animation, not a claim that the browser measured live audio amplitude.
- Dynamic resolution uses frame interval feedback and hysteresis. It changes only render resolution scale, not the selected quality profile, device tier, input controls, shadows or materials. This keeps the project's single-profile behaviour while providing a measured response to sustained frame pressure.
- The 54-element Scene Bible now includes a metricPlan for the 7.6 × 5.6 m target enclosure, human-scale anchors, explicit wall/door closure and assembly rules. Performance targets are checked by npm run validate:camping-scene.
- The no-dependency GLB audit is a CI gate. It checks the published high tier against the current draw, geometry, texture and compression budgets.
- The deterministic geometry, photometry, lightmap budget, impulse response and panorama comparison helpers have unit tests in v3.test.ts.
- PBR policies now distinguish the semi-polished parquet from wood furniture, keep plaster/fabric matte and reduce reflections on screens and official print.

## Deliberately not activated from the kit

The canonical asset is now the photo-reconstructed reference room. It uses UV1 for future lightmap work but contains no baked lightmap atlases. Earlier Phase 07–09 room recipes and scene-bible measurements are historical design records; the active production contract is the supplied reference geometry, flat roof, current interactions, and optimized GLB budgets.

The active Camping loader uses the published visual tiers listed in `public/models/camping/manifest.json`. Phase 02 now declares pinned postprocessing, n8ao and three-mesh-bvh packages, but they are not activated in the production renderer or controller. Basis transcoder files are generated into public/basis from the installed Three.js package during development and builds. The alternate walk controller would replace the existing collision/controller implementation, and its the model tier selector remains bounded by the model manifest and tested GLB budgets. These features remain disabled until their respective phase is tested.

Planar reflections, volumetric cones, dust particles and spatialized room audio are not switched on automatically. They need a camera/asset-aligned lighting pass and real browser validation; enabling them without the scene source would risk floor z-fighting, incorrectly directed beams, invented spatial audio behaviour or excess GPU cost.

## Steps needed for full asset-level rebuild

1. Keep the Blender source deliverable alongside the repository-owned raw GLB.
2. Rebuild tiers with `bash scripts/3d/build-frontend-model.sh` and verify all budgets before publication.
3. Run browser interaction, camera entry, collision and mobile-tier checks against the deployed commit.
4. Keep all 17 backend artist slots and the studio's flat roof in future revisions.

No database/schema changes are required by this visual integration.


## Fonte Blender (Fase 04)

A construção reproduzível da cena executa npm run 3d:blend. O Scene Bible é a entrada métrica; o .blend é a fonte editável e o GLB cru é gerado apenas para validar nomes, extras, materiais e os dois canais UV. O workflow CAMPING 3D Toolchain publica o .blend, relatório JSON e GLB como artefactos de 14 dias. Não marcar a fase concluída enquanto o runner não executar todos os gates.
