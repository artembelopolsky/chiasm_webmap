/* Chiasm.jsPsych Integration

    - Prediction buffer
    - Assigning predictions to trials
    - Attaching start/stop to trials
    - Final save

*/
let predictionBuffer = [];

function setChiasmOverlayInteractive(isInteractive) {
  const root = document.getElementById('chiasm-root');
  if (!root) return;
  root.style.pointerEvents = isInteractive ? 'auto' : 'none';
  if (!isInteractive) {
    root.style.zIndex = '1';
  }
}

const chiasmJsPsych = {
  tracker: null,

  setup: async function(expId, ppId, authToken) {
    try {
      const chiasm = await initChiasmTracker({
        authToken: authToken,        
      });

      if (!chiasm) {
        throw new Error('Tracker failed to initialize');
      }

      chiasm.setUserPredictionCallback(pred => {
        console.log('Received prediction:', pred);
        predictionBuffer.push({ ...pred });
      });

      chiasm.setExpInfo(expId, ppId, true);
      await chiasm.startSession();
      setChiasmOverlayInteractive(true);
      await chiasm.showScreenCalibration();
      await chiasm.setupTrackerWithRetries();
      setChiasmOverlayInteractive(false);

      this.tracker = chiasm;
    } catch (error) {
      console.error('Failed to setup Chiasm tracker:', error);
      alert('Failed to setup eye tracking. Check console for details.');
      setChiasmOverlayInteractive(false);
      throw error;
    }
  },

  createChiasmSetup: function(expId, ppId, authToken) {
    return {
      type: jsPsychCallFunction,
      async: true,
      func: async function(done) {
        try {
          await chiasmJsPsych.setup(expId, ppId, authToken);
        } catch (error) {
          console.error('Failed to setup Chiasm tracker:', error);
        }
        done();
      }
    };
  },

  attachToTrial: function(trial) {
        
    // Preserve original on_load if it exists
    const originalOnLoad = trial.on_load;
    
    trial.on_load = async() => {
        if (originalOnLoad && typeof originalOnLoad === 'function') {
          originalOnLoad.call(trial);
        }

        if (!this.tracker) return;

        let eventId = null;
        if (trial.chiasm_event_id !== undefined) {
          eventId = typeof trial.chiasm_event_id === 'function'
            ? trial.chiasm_event_id.call(trial)
            : trial.chiasm_event_id;
        }

        window.currentTrialTimestamps = eventId != null
          ? await this.tracker.startRecording(eventId)
          : await this.tracker.startRecording();
    };

    const originalOnFinish = trial.on_finish;

    trial.on_finish = async (data) => {
        if (this.tracker) {
          await this.tracker.stopRecording();
          data.chiasm_timestamps = (window.currentTrialTimestamps || []).map(f => ({
            trial_index: data.trial_index,
            frame_number: f.frameNumber,
            frame_id: f.frameID,
            timestamp: f.timestamp,
          }));
        }

        if (originalOnFinish && typeof originalOnFinish === 'function') {
          await originalOnFinish.call(trial, data);
        }
    };

    return trial;
  },

  finalize: async function(jsPsychInstance) {
      if (this.tracker) {
        await this.tracker.ensureAllPredictionsReturned();
      }

      const trials = jsPsychInstance.data.get().values();

      for (const pred of predictionBuffer) {
        const match = trials.flatMap(t => t.chiasm_timestamps || []).find(ts =>
          Math.abs(ts.timestamp - pred.timestamp) < 1
        );
        if (match) {
          const trial = trials.find(t => t.trial_index === match.trial_index);
          if (trial) {
            if (!trial.chiasm_predictions) trial.chiasm_predictions = [];
            trial.chiasm_predictions.push(pred);
          }
        }
      }

      const blob = new Blob([JSON.stringify(trials, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "chiasm_experiment_data.json";
      a.click();
      URL.revokeObjectURL(url);
  },

  cleanupTracker: async function() {
      if (this.tracker) {
        await this.tracker.cleanupTracker();
      }
  }
};