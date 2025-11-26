// ===========================
// GLOBAL SETTINGS
// ===========================

// Space around charts so labels aren't cut off
const margin = { top: 20, right: 30, bottom: 40, left: 60 };

// ===========================
// LOAD BOTH CSV FILES TOGETHER
// ===========================

// Promise.all lets us load more than one file and wait until BOTH are ready
Promise.all([
    d3.csv("tourism_data.csv"),    //Monthly visitor data
    d3.csv("breakdown_data.csv")  //Breakdown Nationality, ports, comparison data
]).then(([monthlyData, breakdownData]) => {

    // Initial dashboard load for year 2024
    updateDashboard("2024");

    // When user selects a different year from dropdown, redraw everything
    d3.select("#yearSelect").on("change", function() {
        updateDashboard(this.value);
    });

     // When screen size changes, redraw all charts so they resize properly
    window.addEventListener("resize", () => {
        const currentYear = d3.select("#yearSelect").property("value");
        updateDashboard(currentYear);
    });

    // Main function that refreshes all charts + KPIs
    function updateDashboard(year) {
         // Split breakdown data into 3 groups
        const nationalityData = breakdownData.filter(d => d.category === "nationality");
        const portData = breakdownData.filter(d => d.category === "port");
        const compData = breakdownData.filter(d => d.category === "comparison");

       // Call each chart function
        drawMonthlyChart(monthlyData, year); // This is now the Area Chart
        drawDonutChart(nationalityData, year);
        drawHorizontalBar(portData, year);
        drawComparisonChart(compData, year);
        
        // Update KPI cards at the top
        updateKPIs(monthlyData, compData, year);
    }

}).catch(error => console.error("Error loading data:", error));

// ===========================
// KPI CARDS (TOTAL / MAX MONTH / AVG / CRUISE)
// ===========================
function updateKPIs(monthlyData, compData, year) {
    let total = 0;       // Add up whole year
    let maxVal = 0;      // Highest month value
    let maxMonth = "";   // Name of month with highest visitors
  
    // Loop through all months
    monthlyData.forEach(d => {  
        const val = +d[year]; // Convert string to number
        total += val;
        if (val > maxVal) { maxVal = val; maxMonth = d.month; }
    });

    // Get cruise ship total from comparison data
    const cruiseObj = compData.find(d => d.type === "Cruise Ship");
    const cruiseTotal = cruiseObj ? +cruiseObj[year] : 0;

    // Update the values in the HTML (with animation)
    animateValue("kpi-total", total);
    d3.select("#kpi-max-month").text(maxMonth);
    d3.select("#kpi-max-value").text(maxVal.toLocaleString() + " visitors");
    animateValue("kpi-avg", Math.round(total / 12));
    animateValue("kpi-cruise", cruiseTotal);
}

// Simple number animation (count up effect)
function animateValue(id, end) {
    const obj = document.getElementById(id);
    if(!obj) return;
    const start = 0;
    const duration = 1000;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start).toLocaleString();
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// ===========================
// CHART 1: MONTHLY AREA CHART
// ===========================
function drawMonthlyChart(data, year) {
    const container = d3.select("#chart-monthly");
    container.selectAll("*").remove(); //clear old chart
    
    //Get container dimensions
    const rect = container.node().getBoundingClientRect();
    const width = rect.width - margin.left - margin.right;
    const height = rect.height - margin.top - margin.bottom;

    // If container is too small, stop drawing
    if(width <= 0) return;

    // Create SVG container
    const svg = container.append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    // Create background gradient for area fill
    const defs = svg.append("defs");
    const gradient = defs.append("linearGradient")
        .attr("id", "gradient")
        .attr("x1", "0%").attr("y1", "0%")
        .attr("x2", "0%").attr("y2", "100%");
    gradient.append("stop").attr("offset", "0%").attr("stop-color", "#667eea").attr("stop-opacity", 0.8);
    gradient.append("stop").attr("offset", "100%").attr("stop-color", "#764ba2").attr("stop-opacity", 0.1);

    // Scales and Axes X=month, Y=visitors
    const x = d3.scalePoint().domain(data.map(d => d.month)).range([0, width]).padding(0.5);
    const y = d3.scaleLinear().domain([0, 260000]).range([height, 0]);

    //Draw x and y axes
    svg.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x));
    svg.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(d => (d/1000) + "k"));

    // Create line and area shapes
    const line = d3.line().x(d => x(d.month)).y(d => y(+d[year])).curve(d3.curveMonotoneX);
    const area = d3.area().x(d => x(d.month)).y0(height).y1(d => y(+d[year])).curve(d3.curveMonotoneX);

    // Draw Area with fade-in animation
    svg.append("path")
        .datum(data)
        .attr("class", "trend-area")
        .attr("d", area)
        .attr("opacity", 0)
        .transition().duration(1000)
        .attr("opacity", 1);

    // Draw Line on top of area
    const path = svg.append("path")
        .datum(data)
        .attr("class", "trend-line")
        .attr("d", line);

    // Animate Line drawing
    const totalLength = path.node().getTotalLength();
    path.attr("stroke-dasharray", totalLength + " " + totalLength)
        .attr("stroke-dashoffset", totalLength)
        .transition().duration(1000).ease(d3.easeCubicOut)
        .attr("stroke-dashoffset", 0);

    // Draw Dots for each month with fade-in
    svg.selectAll(".trend-dot")
        .data(data)
        .enter().append("circle")
        .attr("class", "trend-dot")
        .attr("cx", d => x(d.month))
        .attr("cy", d => y(+d[year]))
        .attr("r", 0)
        .on("mouseover", (e, d) => showTooltip(e, `${d.month}: ${(+d[year]).toLocaleString()}`))
        .on("mouseout", hideTooltip)
        .transition().delay((d, i) => i * 50).duration(500)
        .attr("r", 5);
}

// ===========================
// CHART 2: DONUT CHART (NATIONALITY)
// ===========================
function drawDonutChart(data, year) {
    const container = d3.select("#chart-nationality");
    container.selectAll("*").remove();
    
    const rect = container.node().getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    
    // FIX: Subtract 60 (or 80) instead of 20 to give room for labels!
    const radius = Math.min(width, height) / 2 - 60; 

    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .append("g")
        .attr("transform", `translate(${width/2},${height/2})`);

    const color = d3.scaleOrdinal()
        .domain(data.map(d => d.type))
        .range(["#667eea", "#764ba2", "#f093fb", "#f5576c", "#4facfe", "#48bb78"]);

    const pie = d3.pie().value(d => +d[year]).sort(null);

    const arc = d3.arc()
        .innerRadius(radius * 0.5)
        .outerRadius(radius * 0.9);

    // This arc is purely for positioning labels
    const outerArc = d3.arc()
        .innerRadius(radius * 1.1)
        .outerRadius(radius * 1.1);

    // Draw Slices
    svg.selectAll("path")
        .data(pie(data))
        .enter().append("path")
        .attr("d", arc)
        .attr("fill", d => color(d.data.type))
        .attr("stroke", "white")
        .attr("stroke-width", 2)
        .on("mouseover", (e, d) => showTooltip(e, `${d.data.type}: ${(+d.data[year]).toLocaleString()}`))
        .on("mouseout", hideTooltip);

    // --- ADD LINES ---
    svg.selectAll("polyline")
        .data(pie(data))
        .enter()
        .append("polyline")
        .attr("stroke", "#cbd5e0")
        .attr("stroke-width", 1)
        .attr("fill", "none")
        .attr("points", function(d) {
            if (d.endAngle - d.startAngle < 0.1) return ""; // Hide for tiny slices
            const posA = arc.centroid(d); 
            const posB = outerArc.centroid(d); 
            const posC = outerArc.centroid(d); 
            const midAngle = d.startAngle + (d.endAngle - d.startAngle) / 2;
            posC[0] = (radius * 1.15) * (midAngle < Math.PI ? 1 : -1);
            return [posA, posB, posC];
        });

    // --- ADD LABELS ---
    svg.selectAll("text")
        .data(pie(data))
        .enter()
        .append("text")
        .text(d => {
            if (d.endAngle - d.startAngle < 0.1) return "";
            return d.data.type; // Simple label
        })
        .attr("transform", function(d) {
            const midAngle = d.startAngle + (d.endAngle - d.startAngle) / 2;
            const pos = outerArc.centroid(d);
            // Push text further out based on radius
            pos[0] = (radius * 1.2) * (midAngle < Math.PI ? 1 : -1);
            return `translate(${pos})`;
        })
        .style("text-anchor", function(d) {
            const midAngle = d.startAngle + (d.endAngle - d.startAngle) / 2;
            return midAngle < Math.PI ? "start" : "end";
        })
        .style("font-size", "11px")
        .style("fill", "#4a5568");
}

// ===========================
// CHART 3: HORIZONTAL BARS (PORTS)
// ===========================
function drawHorizontalBar(data, year) {
    const container = d3.select("#chart-ports");
    container.selectAll("*").remove();
    
    //Get container dimensions
    const rect = container.node().getBoundingClientRect();
    const localMargin = { ...margin, left: 100 };
    const width = rect.width - localMargin.left - localMargin.right;
    const height = rect.height - localMargin.top - localMargin.bottom;

    
    const svg = container.append("svg")
        .attr("width", rect.width)
        .attr("height", rect.height)
        .append("g")
        .attr("transform", `translate(${localMargin.left},${localMargin.top})`);

    const x = d3.scaleLinear().domain([0, 450000]).range([0, width]);
    const y = d3.scaleBand().domain(data.map(d => d.type)).range([0, height]).padding(0.3);

    svg.append("g").attr("transform", `translate(0,${height})`)
        .call(d3.axisBottom(x).ticks(3).tickFormat(d => (d/1000) + "k"));

    svg.append("g").call(d3.axisLeft(y));

    svg.selectAll(".port-bar")
        .data(data)
        .enter().append("rect")
        .attr("class", "port-bar")
        .attr("x", 0)
        .attr("y", d => y(d.type))
        .attr("height", y.bandwidth())
        .attr("width", 0)
        .on("mouseover", (e, d) => showTooltip(e, `${d.type}: ${(+d[year]).toLocaleString()}`))
        .on("mouseout", hideTooltip)
        .transition().duration(800).ease(d3.easeCubicOut)
        .attr("width", d => x(+d[year]));
}

// ===========================
// CHART 4: COMPARISON CHART (VERTICAL BARS)
// ===========================
function drawComparisonChart(data, year) {
    const container = d3.select("#chart-comparison");
    container.selectAll("*").remove();
    
    const rect = container.node().getBoundingClientRect();
    const width = rect.width - margin.left - margin.right;
    const height = rect.height - margin.top - margin.bottom;

    const svg = container.append("svg")
        .attr("width", rect.width)
        .attr("height", rect.height)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const x = d3.scaleBand().domain(data.map(d => d.type)).range([0, width]).padding(0.4);
    const y = d3.scaleLinear().domain([0, 1000000]).range([height, 0]);

    svg.append("g").attr("transform", `translate(0,${height})`).call(d3.axisBottom(x));
    svg.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(d => (d/1000) + "k"));

    svg.selectAll(".comp-bar")
        .data(data)
        .enter().append("rect")
        .attr("class", "comp-bar")
        .attr("x", d => x(d.type))
        .attr("width", x.bandwidth())
        .attr("y", height)
        .attr("height", 0)
        .on("mouseover", (e, d) => showTooltip(e, `${d.type}: ${(+d[year]).toLocaleString()}`))
        .on("mouseout", hideTooltip)
        .transition().duration(800).ease(d3.easeCubicOut)
        .attr("y", d => y(+d[year]))
        .attr("height", d => height - y(+d[year]));
}

function showTooltip(event, text) {
    d3.select("#tooltip")
        .style("opacity", 1)
        .style("left", (event.pageX + 15) + "px")
        .style("top", (event.pageY - 30) + "px")
        .text(text);
}

function hideTooltip() {
    d3.select("#tooltip").style("opacity", 0);
}

// ===========================
// EXPORT TO PNG FUNCTION (FIXED)
// ===========================
function saveChart(containerId) {
    const container = document.getElementById(containerId);
    const originalSvg = container.querySelector("svg");
    
    if (!originalSvg) {
        alert("No chart found to export!");
        return;
    }

    // 1. Clone the SVG so we don't mess up the live dashboard
    const clonedSvg = originalSvg.cloneNode(true);

    // 2. Define the CSS styles that are currently in your style.css
    // We must inject these into the SVG so the downloaded image knows how to look
    const styleRules = `
        text { font-family: -apple-system, sans-serif; fill: #4a5568; font-size: 12px; }
        .trend-area { fill: url(#gradient); opacity: 0.6; }
        .trend-line { fill: none; stroke: #667eea; stroke-width: 3px; }
        .trend-dot { fill: white; stroke: #667eea; stroke-width: 2px; }
        .bar { fill: #667eea; }
        .port-bar { fill: #48bb78; }
        .comp-bar { fill: #f6ad55; }
        .domain { stroke: #e2e8f0; }
        .tick line { stroke: #e2e8f0; }
        polyline { fill: none; stroke: #cbd5e0; stroke-width: 1px; }
    `;

    // 3. Create a <style> element and append it to the cloned SVG
    const styleElement = document.createElement("style");
    styleElement.textContent = styleRules;
    clonedSvg.insertBefore(styleElement, clonedSvg.firstChild);

    // 4. Serialize the Cloned SVG
    const serializer = new XMLSerializer();
    let svgString = serializer.serializeToString(clonedSvg);

    // 5. Canvas Setup
    const width = parseInt(clonedSvg.getAttribute("width"));
    const height = parseInt(clonedSvg.getAttribute("height"));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    // 6. Create Image
    const img = new Image();
    const svgBlob = new Blob([svgString], {type: "image/svg+xml;charset=utf-8"});
    const url = URL.createObjectURL(svgBlob);

    img.onload = function() {
        // A. Fill Background White (prevents transparent black backgrounds)
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, width, height);
        
        // B. Draw the Chart
        ctx.drawImage(img, 0, 0);
        
        // C. Download
        const pngUrl = canvas.toDataURL("image/png");
        const downloadLink = document.createElement("a");
        downloadLink.href = pngUrl;
        downloadLink.download = `Belize_Tourism_${containerId}.png`;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        
        URL.revokeObjectURL(url);
    };

    img.src = url;
}