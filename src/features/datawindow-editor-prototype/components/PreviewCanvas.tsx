import { contentHeight, objectsIn, type DemoDocument, type SectionId, type Values } from '../model'
import { ObjectView } from './ObjectView'

interface PreviewCanvasProps {
  doc: DemoDocument
  zoom: number
}

/** The document as a reader would see it: detail repeated, no ruler, grid, strips or selection. */
export function PreviewCanvas({ doc, zoom }: PreviewCanvasProps) {
  const blocks = doc.bands.flatMap(band =>
    band.id === 'detail' ? doc.rows.map(values => ({ band, values })) : [{ band, values: doc.values }],
  )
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
    <div className="mx-auto w-max p-4">
      <div
        className="relative overflow-hidden shadow-[0_1px_4px_rgb(0_0_0/0.28)]"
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
              <div key={index} className="relative" style={{ height: band.height }}>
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
