console.log("MAIN JS LOADED");
// Initialize map and save initial view


var map = L.map('map', {
  zoomControl: false,
  minZoom: 3,
  maxZoom: 8
}).setView([25, 90], 4);

var initialCenter = map.getCenter();
var initialZoom = map.getZoom();

var bounds = L.latLngBounds(
  [ -60, -180 ],
  [ 85, 180 ]
);

map.setMaxBounds(bounds);

// create zoom FIRST (ordering is fixed later, so that the zoom control appears above the legend)
var zoom = L.control.zoom({
  position: 'bottomright'
});



// Create a separate pane for labels so they stay above basemap // ------------------------------------------------------------
// and do not block mouse interactions
map.createPane('labels');
map.getPane('labels').style.zIndex = 650;
map.getPane('labels').style.pointerEvents = 'none';

// Combination of Layers as Basemap (combined terrain visualization) -----------------------
var Esri_WorldShadedRelief = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', {
	attribution: 'Tiles &copy; Esri &mdash; Source: Esri',
	maxZoom: 13
});



const STADIA_API_KEY= '450a86ae-b8cf-4175-bff5-5de433756011';

var Stadia_StamenTonerLabels = L.tileLayer(
'https://tiles.stadiamaps.com/tiles/stamen_toner_labels/{z}/{x}/{y}{r}.{ext}?api_key=' + STADIA_API_KEY,
{
pane: 'labels',
minZoom: 0,
maxZoom: 20,
attribution: '&copy; <a href="https://www.stadiamaps.com/" target="_blank">Stadia Maps</a> &copy; <a href="https://www.stamen.com/" target="_blank">Stamen Design</a> &copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
ext: 'png'
}
);
var Stadia_StamenTerrainLines = L.tileLayer(
'https://tiles.stadiamaps.com/tiles/stamen_terrain_lines/{z}/{x}/{y}{r}.{ext}?api_key=' + STADIA_API_KEY,
{
minZoom: 0,
maxZoom: 20,
attribution: '&copy; <a href="https://www.stadiamaps.com/" target="_blank">Stadia Maps</a> &copy; <a href="https://www.stamen.com/" target="_blank">Stamen Design</a> &copy; <a href="https://openmaptiles.org/" target="_blank">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
ext: 'png'
}
);

// Group basemap layers into one selectable basemap
var basemaps = {
  "Terrain combo": L.layerGroup([
    Esri_WorldShadedRelief,
    Stadia_StamenTerrainLines,
    Stadia_StamenTonerLabels
  ])
};

// activate by default:
basemaps["Terrain combo"].addTo(map);


// fetch geojson data -------------------------------------------------------------------------------------
  var geojson;

  fetch('data/degradation_MGCI_clean.json')
    .then(response => response.json())
    .then(data => {
      geojson= L.geoJSON(data, {
        style: style, // apply choropleth styling
        onEachFeature: onEachFeature // add interactions and popups
      }).addTo(map);
      
       const bounds = geojson.getBounds();

    map.fitBounds(bounds);
    map.setMaxBounds(bounds.pad(0.2));
    });

   



    
//Chloropleth "mountains" styling ----------------------------------------------------------
  function getColor(d) {
    return d >= 5.0  ? '#E64C00' :
           d >= 3.0 ? '#FD8D3C' :
           d >= 1.0  ? '#FECC5C' : 
           d > 0.0  ? '#FFFFB2': 
                     '#a69f9f'; // no data countries           
  }

  function style(feature) {
      return {
          fillColor: getColor(feature.properties.Value_DGRDP),
          weight: 1,
          opacity: 1,
          color: '#2f2929',
          //dashArray: '2',
          fillOpacity: 0.7
      };
  }


//Interaction highlight country when hovering ------------------------------------------------------------
  function highlightFeature(e) {
    var layer = e.target;

    layer.setStyle({
        weight: 1.5,
        color: '#ffffff',
        dashArray: '',
        fillOpacity: 0.7
    });

    layer.bringToFront();
    info.update(layer.feature.properties);
  }

  function resetHighlight(e) {
      geojson.resetStyle(e.target);
      info.update();
  }

//Check if a country has valid MGCI data------------------------------------------------------------
  function hasData(p) {
    return p.MGCI !== null && !isNaN(p.MGCI);
  }

//Per-feature interactions: hover, popup, and charts---------------------------------------
  function onEachFeature(feature, layer) {

    //HoverInteraction
    layer.on({
      mouseover: highlightFeature,
      mouseout: resetHighlight
    });

    // Popup with pie chart container
    layer.bindPopup(function() {
      const p = feature.properties;

      if (!hasData(p)) {
      return `
        <h4>${p.nam_en}</h4>
        <div style="color:#777;">No data available for this country.</div>
      `;
    }
      return `
        <h4>${p.nam_en}</h4>
        Hover over the chart to see values for each category.
        <canvas id="chart-${p.iso3cd}" width="250" height="250" style="display:block;margin:auto;"></canvas>
        <div style="text-align:center;"><b>MGCI:</b> ${p.MGCI} %</div>
      `;
    });

    // Create pie chart when popup opens
    layer.on('popupopen', function(e) {
      const p = feature.properties;
      if (!hasData(p)) return; 

      // Wait for loading 
      requestAnimationFrame(() => {
        const canvas = document.getElementById(`chart-${p.iso3cd}`);
        if (!canvas) return; 

        const ctx = canvas.getContext('2d');

        // Total land cover from all land classes
        const totalLandcover = 
            p.ARTIFICIAL + p.CROPLAND + p.GLACIERS + p.GRASSLAND +
            p.HERB_AQUA_FLOOD + p.INLAND_WATER + p.SHRUB_COVERED +
            p.SPARSE_NAT_VEG + p.TERRESTRIAL_BARREN + p.TREE_COVERED;

         // Categories included in MGCI
        const greenValues = [
          p.TREE_COVERED,
          p.GRASSLAND,
          p.CROPLAND,
          p.SHRUB_COVERED,
          p.HERB_AQUA_FLOOD
        ];

        // Remaining land classes not included in MGCI
        const otherValue = Math.max(0, totalLandcover - greenValues.reduce((a,b)=>a+b,0));
        const otherValueRounded = parseFloat(otherValue.toFixed(1));

        const values = [...greenValues, otherValueRounded];

        const labels = [
          "Tree covered",
          "Grassland",
          "Cropland",
          "Shrub covered",
          "Herb Aqua Flood",
          "Not included in index"
        ];
        
        // Destroy existing chart to prevent duplicates
        const existingChart = window[`chart-${p.iso3cd}`];
        if (existingChart && typeof existingChart.destroy === "function") {
          existingChart.destroy();
        }

          // Create pie chart
        window[`chart-${p.iso3cd}`] = new Chart(ctx, {
          type: 'pie',
          data: {
            labels: labels,
            datasets: [{
              data: values,
              backgroundColor: [
                "#00734C",
                "#189245",
                "#3BB143",
                "#7FD067",
                "#c7e9c0",
                "#CCCCCC"
              ]
            }]
          },
          options: {
            responsive: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: function(context) {
                    const total = context.dataset.data.reduce((a,b)=>a+b,0);
                    const value = context.raw;
                    const percentage = ((value/total)*100).toFixed(1);
                    return `${percentage}%`;
                  }
                }
              }
            }
          }
        });
      });
    });

  
  // Destroy chart when popup closes
  layer.on('popupclose', function(e) {
    const p = feature.properties;
    const chartId = `chart-${p.iso3cd}`;
    const chart = window[chartId];
    if (chart && typeof chart.destroy === "function") {
      chart.destroy();
    }
    delete window[chartId];
  });
}




//information box to display degradation when hovering over a country-----------------------------------------------
var info = L.control();

  info.onAdd = function (map) {
      this._div = L.DomUtil.create('div', 'info'); // create a div with a class "info"
      this.update();
      return this._div;
  };

  // method that we will use to update the control based on feature properties passed
  info.update = function (props) {
      this._div.innerHTML = '<h4>Quick comparison of indeces</h4>' +  (props ?
          '<b>' + props.nam_en + '</b><br/>' + 'Proportion of Degraded Mountain Land: '+ props.Value_DGRDP + ' %' + '<br>' + 'Mountain Green Cover Index: '+ props.Value_MGCI + ' %'
          : 'Hover over a mountain area');
  };

info.addTo(map);


//Legend for degraded mountain land-----------------------------------------------------------------------------
var legend = L.control({position: 'bottomright'});

legend.onAdd = function (map) {
    var div = L.DomUtil.create('div', 'info legend'),
        grades = [0, 1, 3, 5], // Startwerte der Intervalle
        maxValue = 7.6,        // feste Obergrenze für das letzte Intervall
        labels = [];

 labels.push(
  '<h4>Proportion of Degraded Mountain Land in % <br> 2000-2021 ' +
  '<button class="info-btn" onclick="openModal(\'Degradation of Mountain Land (2000–2021)<br><br>' +
  'This indicator shows the proportion of mountain areas that experienced land degradation between 2000 and 2021. ' +
  'Degradation is identified based on negative trends in vegetation, land cover, and soil productivity derived from remote sensing data. ' +
  'Higher values indicate a larger share of mountain land affected by degradation, while lower values suggest more stable or improving ecosystem conditions. ' +
  'The indicator supports the assessment of ecosystem health and sustainable land management in mountain regions under SDG 15.\')">ℹ</button></h4>'
  );

  for (var i = 0; i < grades.length; i++) {
      var from = grades[i];
      var to;

      if (i < grades.length - 1) {
          to = (grades[i + 1]);
      } else {
          to = maxValue;
      }

      labels.push(
          '<i style="background:' + getColor(from + 0.01) + '"></i> ' +
          from + '&ndash;' + to
      );
  }

    div.innerHTML = labels.join('<br>');
    return div;
  };

legend.addTo(map);


//Legend for MGCI--------------------------------------------------------
var pieLegendImg = L.control({position: 'bottomright'});

  pieLegendImg.onAdd = function(map) {
    var div = L.DomUtil.create('div', 'pie-legend-img');
    div.style.background = 'white';
    div.style.padding = '4px';
    div.style.borderRadius = '4px';
    div.style.boxShadow = '0 0 5px rgba(0,0,0,0.3)';

  div.innerHTML  =
    '<h4>Mountain Green Cover Index (MGCI) in % <br> 2021 ' +
    '<button class="info-btn" onclick="openModal(\'<b>Mountain Green Cover Index (MGCI)</b><br><br>' +
    'The Mountain Green Cover Index indicates the percentage of a mountain region covered by vegetation. ' +
    'It includes forests, grasslands, shrubland, and other permanently vegetated areas. ' +
    'Higher values indicate largely intact ecosystems, while lower values point to more intensively used or degraded mountain environments.<br><br>' +
    'The index is derived from classified land cover data based on remote sensing and is used as an SDG indicator ' +
    'to assess the condition and sustainable management of mountain ecosystems under SDG 15.2.\')">ℹ</button></h4>';
  
    div.innerHTML += '<img src="data/legend_piechart.png" style="width:200px;">';
    return div;
  };

pieLegendImg.addTo(map);



// Bookmark zoom + popup interaction ----------------------------------------------------------
function zoomToCountryWithPopup(name, popupText) {
    geojson.eachLayer(function(layer) {
        if (layer.feature.properties.nam_en === name) {

            // Vorheriges Popup schließen
            map.closePopup();

            const center = layer.getBounds().getCenter();
            const smallCountries = ['Sri Lanka', 'Brunei Darussalam']; // kleine Länder
            const zoomLevel = smallCountries.includes(name) ? 6 : null;

            if (zoomLevel) {
                // fixed zoom for small scale countries
                map.setView(center, zoomLevel);
                setTimeout(() => {
                    L.popup({ closeOnClick: true, autoClose: true })
                        .setLatLng(center)
                        .setContent(popupText)
                        .openOn(map);
                }, 300);
            } else {
                // fitbounds for bigger countries
                map.fitBounds(layer.getBounds());
                setTimeout(() => {
                    L.popup({ closeOnClick: true, autoClose: true })
                        .setLatLng(center)
                        .setContent(popupText)
                        .openOn(map);
                }, 300); // 300ms Delay statt zoomend
            }
        }
    });
}

  // Reset-Button
  function resetView() {
      map.setView(initialCenter, initialZoom);
  }

  var bookmarks = L.control({position: 'bottomleft'});

  bookmarks.onAdd = function (map) {
      var div = L.DomUtil.create('div', 'bookmark');
      
  div.innerHTML += '<button onclick="zoomToCountryWithPopup(\'Papua New Guinea\', \'<b>Papua New Guinea</b><br><br>' +
  'Compared to the other countries in this study area, Papua New Guinea has experienced minimal land degradation over the years.<br>' +
  'The MGCI is 99.14%, one of the highest among the countries studied.<br>' +
  'This combination of indices suggests that the ecosystem is largely intact.\')">Papua New Guinea</button><br>';
      
  div.innerHTML += '<button onclick="zoomToCountryWithPopup(\'Sri Lanka\', \'<b>Sri Lanka</b><br><br>' +
  'Sri Lanka shows the highest proportion of degraded mountain land in the study area, at 7.6%.<br>' +
  'Despite this, MGCI is also relatively high at 87%.<br>' +
  'This combination suggests that while large areas of vegetation remain intact, some regions have experienced significant localized degradation, likely due to intensive agriculture, deforestation, or land-use changes in mountainous areas.\')">Sri Lanka</button><br>';

  div.innerHTML += '<button onclick="zoomToCountryWithPopup(\'Thailand\', \'<b>Thailand</b><br><br>' +
  'Thailand shows both a relatively high MGCI and a high proportion of degraded mountain land.<br>' +
  'This pattern is similar to other countries in Southeast Asia, where forest cover remains substantial but localized land degradation occurs.<br>' +
  'Possible reasons include intensive agriculture, deforestation for plantations, and land-use changes in mountainous regions.<br>' +
  'Overall, while the vegetation cover is largely intact, these pressures highlight the need for sustainable land management.\')">Thailand</button><br>';
      
      div.innerHTML += '<button onclick="resetView()">Reset View</button><br>';
      return div;
  };

bookmarks.addTo(map);

// Modal window logic for legend info buttons----------------------------------------------
const modal = document.getElementById("infoModal");
const span = document.querySelector(".close");

function openModal(text) {
  document.getElementById("modalText").innerHTML = text;
  modal.style.display = "block";
}

span.onclick = function() {
  modal.style.display = "none";
}

window.onclick = function(event) {
  if (event.target == modal) {
    modal.style.display = "none";
  }

}

// zoom LAST → forces it to TOP visually----------------------------------------------
zoom.addTo(map);


// ==========================
// EYE TRACKING + EXPERIMENT
// ==========================


// hide webmap in the beginning before experiment starts
document.getElementById("map-container").classList.add("hidden");

// // WebGazer starten
// let gazeData = [];

// webgazer.setGazeListener((data, timestamp) => {
//   if (data) {
//     gazeData.push({
//       x: data.x,
//       y: data.y,
//       t: timestamp
//     });
//   }
// }).begin();

//  initiate jsPsych 

const CHIASM_AUTH_TOKEN = "trk_fZdhev5G2i4FzZ0IQobegtOuSFLb9dlgGI8cvRHsAcb";
const expId = "vmwkul7zr6drecw8m5a39hgv";
const ppId  = "YOUR_PARTICIPANT_ID";

const chiasmSetup = chiasmJsPsych.createChiasmSetup(
  expId,
  ppId,
  CHIASM_AUTH_TOKEN
);


var jsPsych = initJsPsych({
  default_iti: 250,
  on_finish: async function () {
    await chiasmJsPsych.finalize(jsPsych);
    jsPsych.data.displayData();
  }
});
 
const timeline = [];

// Trials
const welcome = {
  type: jsPsychHtmlButtonResponse,
  stimulus: "<p>Welcome</p>",
  choices: ["Start"]
};

timeline.push(welcome);

const instruction_task1 = {
  type: jsPsychHtmlButtonResponse,
  stimulus: `<p>Please look at the map</p>
  <p> You have 30 seconds to explore the topic<p/>`,
  choices: ["Start"]
};
timeline.push(instruction_task1);


///
timeline.push(chiasmSetup);


const map_task1= chiasmJsPsych.attachToTrial( {
  type: jsPsychHtmlKeyboardResponse,
  stimulus: "",
  choices: [" "],
  trial_duration: 30000,

  on_start: () => {
    const container = document.getElementById("map-container");
    container.classList.remove("hidden");

    setTimeout(() => {
      if (window.map) {
        window.map.invalidateSize();
      }
    }, 100);
  },

  on_finish: () => {
    document.getElementById("map-container").classList.add("hidden");
  }
});

timeline.push(map_task1);


const instruction_task2 = {
  type: jsPsychHtmlButtonResponse,
  stimulus: "<p>Please click the SPACE bar when you find a country that belongs to the class with the highest mountain land degradation</p>",
  choices: ["Start"]
};
timeline.push(instruction_task2);


const map_task2 = {
  type: jsPsychHtmlKeyboardResponse,
  stimulus: "",
  choices: [" "],
  //trial_duration: 30000,

  on_start: () => {
    const container = document.getElementById("map-container");
    container.classList.remove("hidden");

    setTimeout(() => {
      if (window.map) {
        window.map.invalidateSize();
      }
    }, 100);
  },

  on_finish: () => {
    document.getElementById("map-container").classList.add("hidden");
  }
};

timeline.push(map_task2);

//Debrief
const debrief = {
  type: jsPsychHtmlKeyboardResponse, 
  stimulus: "Thank you for participating",
  choices: [" "]
}

timeline.push(debrief);

// starts experiment 
jsPsych.run(timeline);
