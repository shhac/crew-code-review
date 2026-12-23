// `?theme-tour` puts sliders over the foot of the page that run the year from
// day to day and the day from hour to hour, to see how it changes. Read once
// at load; without it nothing of the tour is fetched or drawn.
export const touring = new URLSearchParams(location.search).has('theme-tour');
