webgazer.setGazeListener(function(data, elapsedTime) {
	if (data == null) {
		return;
	}
	var xprediction = data.x; //these x coordinates are relative to the viewport
	var yprediction = data.y; //these y coordinates are relative to the viewport
	console.log(elapsedTime); //elapsed time is based on time since begin was called
}).begin();


/* // Force video to stay visible and positioned
setInterval(() => {
  const video = document.getElementById("webgazerVideoContainer");
  if (video) {
    video.style.display = "block";
    video.style.position = "fixed";
    video.style.bottom = "10px";
    video.style.left = "10px";
    video.style.width = "50px";
    video.style.zIndex = "9999";
  }
}, 500); */


webgazer
  .setVideoViewerSize(200, 150)
  .showVideo(true)
  .showFaceOverlay(true)
  .showFaceFeedbackBox(true);