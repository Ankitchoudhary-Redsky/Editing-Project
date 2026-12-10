export function preparePageDocumentScene(
  sourceScene: Record<string, unknown>,
  originalImageObjectId: string,
  createId: () => string = () => crypto.randomUUID(),
) {
  const scene = structuredClone(sourceScene)
  if (!Array.isArray(scene.objects)) return scene

  scene.objects = scene.objects.map((value) => {
    if (!value || typeof value !== "object") return value
    const object = value as Record<string, unknown>
    const isBaseImage = object.isBaseImage === true
    const nextObject: Record<string, unknown> = {
      ...object,
      collabId: isBaseImage ? originalImageObjectId : createId(),
    }
    delete nextObject.collabUpdatedAt
    delete nextObject.collabUpdatedBy
    return nextObject
  })

  return scene
}