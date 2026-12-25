# Browser benchmark

Asset digests `84b7c6712014` to `0073e3c9c1c5`.
Chrome 159.0.8154.113, 15 samples per case.
All times in ms. P90 uses nearest rank. Negative changes indicate lower latency.
Review flags require a median increase of at least 20% and 5 ms.
Frame time includes synchronous work and two animation frame callbacks.

| Tasks | Action | Timing | Median before | Median after | Change | P90 before | P90 after | Review |
| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | :--- |
| 50 | filter | syncMs | 14.0 | 1.0 | -92.9% | 54.0 | 1.0 |  |
| 50 | filter | frameMs | 49.0 | 31.0 | -36.7% | 111.0 | 34.0 |  |
| 50 | render | syncMs | 13.0 | 1.0 | -92.3% | 15.0 | 1.0 |  |
| 50 | render | frameMs | 48.0 | 33.0 | -31.2% | 65.0 | 36.0 |  |
| 50 | search | syncMs | 13.0 | 1.0 | -92.3% | 15.0 | 2.0 |  |
| 50 | search | frameMs | 48.0 | 31.0 | -35.4% | 53.0 | 34.0 |  |
| 100 | filter | syncMs | 23.0 | 4.0 | -82.6% | 28.0 | 6.0 |  |
| 100 | filter | frameMs | 66.0 | 47.0 | -28.8% | 81.0 | 64.0 |  |
| 100 | render | syncMs | 26.0 | 2.0 | -92.3% | 30.0 | 2.0 |  |
| 100 | render | frameMs | 79.0 | 64.0 | -19.0% | 80.0 | 65.0 |  |
| 100 | search | syncMs | 20.0 | 4.0 | -80.0% | 24.0 | 7.0 |  |
| 100 | search | frameMs | 51.0 | 48.0 | -5.9% | 83.0 | 50.0 |  |
| 500 | filter | syncMs | 94.0 | 12.0 | -87.2% | 113.0 | 16.0 |  |
| 500 | filter | frameMs | 195.0 | 96.0 | -50.8% | 226.0 | 112.0 |  |
| 500 | render | syncMs | 108.0 | 4.0 | -96.3% | 123.0 | 5.0 |  |
| 500 | render | frameMs | 207.0 | 97.0 | -53.1% | 245.0 | 116.0 |  |
| 500 | search | syncMs | 68.0 | 10.0 | -85.3% | 72.0 | 15.0 |  |
| 500 | search | frameMs | 128.0 | 79.0 | -38.3% | 140.0 | 82.0 |  |
| 1000 | filter | syncMs | 137.0 | 23.0 | -83.2% | 172.0 | 27.0 |  |
| 1000 | filter | frameMs | 306.0 | 158.0 | -48.4% | 350.0 | 191.0 |  |
| 1000 | render | syncMs | 181.0 | 6.0 | -96.7% | 251.0 | 7.0 |  |
| 1000 | render | frameMs | 378.0 | 159.0 | -57.9% | 504.0 | 162.0 |  |
| 1000 | search | syncMs | 98.0 | 20.0 | -79.6% | 132.0 | 26.0 |  |
| 1000 | search | frameMs | 177.0 | 112.0 | -36.7% | 225.0 | 130.0 |  |
