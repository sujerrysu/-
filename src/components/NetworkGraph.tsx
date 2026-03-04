import { useEffect, useRef } from 'react';
import * as d3 from 'd3';

export interface GraphNode extends d3.SimulationNodeDatum {
  id: string;
  name: string;
  price: string;
  isMain: boolean;
  expanded: boolean;
}

export interface GraphLink extends d3.SimulationLinkDatum<GraphNode> {
  source: string | GraphNode;
  target: string | GraphNode;
  label: string;
}

interface NetworkGraphProps {
  nodes: GraphNode[];
  links: GraphLink[];
  onNodeClick: (ticker: string) => void;
  expandingNode: string | null;
}

export default function NetworkGraph({ nodes, links, onNodeClick, expandingNode }: NetworkGraphProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current || nodes.length === 0) return;

    const width = svgRef.current.clientWidth;
    const height = svgRef.current.clientHeight || 450;

    // Deep copy to avoid mutating React state
    const nodesCopy = nodes.map(n => ({ ...n }));
    const linksCopy = links.map(l => ({ ...l }));

    d3.select(svgRef.current).selectAll("*").remove();

    const svg = d3.select(svgRef.current)
      .attr("viewBox", [0, 0, width, height]);

    const nodeWidth = 110;
    const nodeHeight = 64;

    const simulation = d3.forceSimulation(nodesCopy as any)
      .force("link", d3.forceLink(linksCopy).id((d: any) => d.id).distance(180))
      .force("charge", d3.forceManyBody().strength(-1000))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collide", d3.forceCollide().radius(70));

    // Draw links
    const link = svg.append("g")
      .selectAll("line")
      .data(linksCopy)
      .join("line")
      .attr("stroke", "#404040")
      .attr("stroke-width", 2);

    // Draw link labels
    const linkText = svg.append("g")
      .selectAll("text")
      .data(linksCopy)
      .join("text")
      .attr("fill", "#a3a3a3")
      .attr("font-size", "10px")
      .attr("text-anchor", "middle")
      .text(d => d.label);

    // Draw nodes
    const node = svg.append("g")
      .selectAll("g")
      .data(nodesCopy)
      .join("g")
      .style("cursor", d => d.expanded ? "grab" : "pointer")
      .call(drag(simulation) as any)
      .on("click", (event, d) => {
        if (!d.expanded && d.id !== expandingNode) {
          onNodeClick(d.id);
        }
      });

    // Node background (Block)
    node.append("rect")
      .attr("width", nodeWidth)
      .attr("height", nodeHeight)
      .attr("x", -nodeWidth / 2)
      .attr("y", -nodeHeight / 2)
      .attr("rx", 8)
      .attr("fill", d => d.isMain ? "#064e3b" : "#18181b") // emerald-900 vs zinc-900
      .attr("stroke", d => d.id === expandingNode ? "#3b82f6" : (d.isMain ? "#10b981" : "#3f3f46"))
      .attr("stroke-width", d => d.id === expandingNode ? 2 : 1)
      .style("transition", "stroke 0.3s");

    // Ticker
    node.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -12)
      .attr("fill", "#ffffff")
      .attr("font-size", "14px")
      .attr("font-weight", "bold")
      .text(d => d.id);

    // Company Name
    node.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 4)
      .attr("fill", "#a3a3a3")
      .attr("font-size", "10px")
      .text(d => d.name.length > 12 ? d.name.substring(0, 11) + '...' : d.name);

    // Price
    node.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 22)
      .attr("fill", "#34d399")
      .attr("font-size", "12px")
      .attr("font-family", "monospace")
      .text(d => d.price || '暂无数据');

    // Expand Icon (+)
    const expandableNodes = node.filter(d => !d.expanded);
    
    expandableNodes.append("circle")
      .attr("cx", nodeWidth / 2)
      .attr("cy", -nodeHeight / 2)
      .attr("r", 10)
      .attr("fill", d => d.id === expandingNode ? "#3b82f6" : "#27272a")
      .attr("stroke", "#3f3f46")
      .attr("stroke-width", 1);

    expandableNodes.append("text")
      .attr("x", nodeWidth / 2)
      .attr("y", -nodeHeight / 2 + 4)
      .attr("text-anchor", "middle")
      .attr("fill", "#ffffff")
      .attr("font-size", "14px")
      .attr("font-weight", "bold")
      .text(d => d.id === expandingNode ? "..." : "+");

    simulation.on("tick", () => {
      link
        .attr("x1", d => (d.source as any).x)
        .attr("y1", d => (d.source as any).y)
        .attr("x2", d => (d.target as any).x)
        .attr("y2", d => (d.target as any).y);

      linkText
        .attr("x", d => ((d.source as any).x + (d.target as any).x) / 2)
        .attr("y", d => ((d.source as any).y + (d.target as any).y) / 2 - 6);

      node.attr("transform", d => `translate(${d.x},${d.y})`);
    });

    function drag(simulation: any) {
      function dragstarted(event: any) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        event.subject.fx = event.subject.x;
        event.subject.fy = event.subject.y;
      }
      function dragged(event: any) {
        event.subject.fx = event.x;
        event.subject.fy = event.y;
      }
      function dragended(event: any) {
        if (!event.active) simulation.alphaTarget(0);
        event.subject.fx = null;
        event.subject.fy = null;
      }
      return d3.drag()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended);
    }

    return () => {
      simulation.stop();
    };
  }, [nodes, links, expandingNode, onNodeClick]);

  return (
    <div className="w-full h-[450px] bg-neutral-900/20 rounded-2xl border border-neutral-800/50 overflow-hidden relative">
      <svg ref={svgRef} className="w-full h-full" />
      <div className="absolute bottom-3 right-3 text-[10px] text-neutral-500 flex items-center gap-3 bg-neutral-900/80 px-3 py-1.5 rounded-lg border border-neutral-800">
        <span className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-sm bg-[#064e3b] border border-emerald-500"></div> 主体</span>
        <span className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-sm bg-[#18181b] border border-neutral-600"></div> 关联方</span>
        <span className="flex items-center gap-1.5"><div className="w-4 h-4 rounded-full bg-neutral-800 border border-neutral-600 flex items-center justify-center text-white font-bold leading-none pb-0.5">+</div> 可展开</span>
      </div>
    </div>
  );
}
