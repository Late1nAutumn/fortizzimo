// Stable track reference: (libraryId, relKey of audio file, subIndex = CUE TRACK no or 0).

export function makeRef(libraryId, relKey, subIndex) {
  return { libraryId, relKey, subIndex };
}

export function refEquals(a, b) {
  return a.libraryId === b.libraryId && a.relKey === b.relKey && a.subIndex === b.subIndex;
}

export function refToString(r) {
  return `${r.libraryId}|${r.subIndex}|${r.relKey}`;
}
