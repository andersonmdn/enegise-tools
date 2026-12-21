import { contentHeight, objectsIn, previewBlocks, type DemoDocument, type SectionId, type Values } from '../model'
import { ObjectView } from './ObjectView'

interface PreviewCanvasProps {
  doc: DemoDocument
  zoom: number
}

/**
 * The document as a reader would see it: the detail once per row, the group bands once per group,
 * and no ruler, grid, band strip or selection.
 */
export function PreviewCanvas({ doc, zoom }: PreviewCanvasProps) {
  const blocks = previewBlocks(doc)
  const height = contentHeight(blocks.map(block => block.band))

  function renderObjects(section: SectionId, values: Values) {
    return objectsIn(doc, section).map(object => (
      <div
        key={object.name}
        className="absolute"
        style={{ left: object.x, top: object.y, width: object.width, height: object.height }}
      >
        <ObjectView object={object} value={values[object.name]} />
      </div>
    ))
  }

  return (
    // The padding is the MARGIN that the page keeps free when it fits the paper to the width.
    <div className="mx-auto w-max p-4">
      <div
        data-testid="preview-paper"
        className="relative overflow-hidden shadow-[0_2px_10px_rgb(0_0_0/0.22)]"
        style={{ width: doc.width * zoom, height: height * zoom, colorScheme: 'light' }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{ width: doc.width, height, transform: `scale(${zoom})` }}
        >
          <div className="absolute inset-0">
            {blocks.map(({ band }, index) => (
              <div key={index} style={{ height: band.height, background: band.fill }} />
            ))}
          </div>
          <div className="absolute inset-0">{renderObjects('background', doc.values)}</div>
          <div className="absolute inset-0">
            {blocks.map(({ band, values }, index) => (
              <div key={index} data-preview-band={band.kind} className="relative" style={{ height: band.height }}>
                {renderObjects(band.id, values)}
              </div>
            ))}
          </div>
          <div className="absolute inset-0">{renderObjects('foreground', doc.values)}</div>
        </div>
      </div>
    </div>
  )
}
