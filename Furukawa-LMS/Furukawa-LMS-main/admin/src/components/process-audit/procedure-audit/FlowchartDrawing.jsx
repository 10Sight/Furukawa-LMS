import React from 'react';
import procedureFlowchart from '../../../pages/process-audit/procedureFlowchart.json';

export default function FlowchartDrawing({ width, height }) {
  const arrowId = 'procedure-flowchart-arrow';
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 overflow-hidden"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <defs>
        <marker id={arrowId} markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M 0 0 L 8 4 L 0 8 z" fill="#000000" />
        </marker>
      </defs>
      {procedureFlowchart.items
        // The workbook drawing contains two stray connectors anchored at rows
        // 203 and 207, outside the Procedure sheet's 105-row used range. They
        // are export artifacts, not part of the form or its flowchart.
        .filter((item) => item.x < width && item.y < height && item.x + item.width > 0 && item.y + item.height > 0)
        .map((item, index) => {
          const centerX = item.x + item.width / 2;
          const centerY = item.y + item.height / 2;
          const rotation = item.rotation ? `rotate(${item.rotation} ${centerX} ${centerY})` : undefined;
          const strokeProps = {
            stroke: item.stroke || 'none',
            strokeWidth: item.strokeWidth || 0,
            markerEnd: item.arrowEnd ? `url(#${arrowId})` : undefined,
            markerStart: item.arrowStart ? `url(#${arrowId})` : undefined,
          };

          if (item.kind === 'connector') {
            let d;
            if (item.geometry.startsWith('bentConnector')) {
              const reversed = item.rotation === 180;
              const startX = reversed ? item.endX : item.startX;
              const startY = reversed ? item.endY : item.startY;
              const endX = reversed ? item.startX : item.endX;
              const endY = reversed ? item.startY : item.endY;
              if (item.name === 'AutoShape 86') {
                const outerX = 288;
                const actualStartY = 1260.611;
                d = `M ${startX} ${actualStartY} H ${outerX} V ${endY} H ${endX}`;
              } else if (item.name === 'AutoShape 87') {
                const outerX = 288;
                const actualStartY = 1896.333;
                d = `M ${startX} ${actualStartY} H ${outerX} V ${endY} H ${endX}`;
              } else {
                const middleY = startY + (endY - startY) * 0.5;
                d = `M ${startX} ${startY} V ${middleY} H ${endX} V ${endY}`;
              }
            } else {
              d = `M ${item.startX} ${item.startY} L ${item.endX} ${item.endY}`;
            }
            return <path key={`${item.name}-${index}`} d={d} fill="none" strokeLinejoin="round" strokeLinecap="round" {...strokeProps} />;
          }

          let shape;
          if (item.geometry === 'diamond') {
            shape = (
              <polygon
                points={`${centerX},${item.y} ${item.x + item.width},${centerY} ${centerX},${item.y + item.height} ${item.x},${centerY}`}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          } else if (item.geometry === 'ellipse' || item.geometry === 'arc') {
            shape = (
              <ellipse
                cx={centerX}
                cy={centerY}
                rx={item.width / 2}
                ry={item.height / 2}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          } else {
            shape = (
              <rect
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                fill={item.fill || 'none'}
                {...strokeProps}
              />
            );
          }

          return (
            <g key={`${item.name}-${index}`} transform={rotation}>
              {shape}
              {item.text && (
                <foreignObject x={item.x} y={item.y} width={item.width} height={item.height}>
                  <div
                    xmlns="http://www.w3.org/1999/xhtml"
                    style={{
                      boxSizing: 'border-box',
                      display: 'flex',
                      width: '100%',
                      height: '100%',
                      alignItems: item.textAnchor === 'ctr' ? 'center' : item.textAnchor === 'b' ? 'flex-end' : 'flex-start',
                      justifyContent: item.textAlign === 'center' ? 'center' : item.textAlign === 'right' ? 'flex-end' : 'flex-start',
                      padding: `${item.padding[0]}px ${item.padding[1]}px ${item.padding[2]}px ${item.padding[3]}px`,
                      color: item.textColor,
                      fontFamily: item.fontName,
                      fontSize: `${item.fontSize}pt`,
                      fontWeight: item.bold ? 'bold' : 'normal',
                      fontStyle: item.italic ? 'italic' : 'normal',
                      lineHeight: 'normal',
                      textAlign: item.textAlign,
                      whiteSpace: 'pre-wrap',
                      overflow: 'hidden',
                    }}
                  >
                    {item.text}
                  </div>
                </foreignObject>
              )}
            </g>
          );
        })}
    </svg>
  );
}
