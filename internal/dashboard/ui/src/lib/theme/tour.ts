// `?theme-tour` puts a slider over the foot of the page that runs the year
// from day to day, to see how it changes. Read once at load; without it
// nothing of the tour is fetched or drawn.
export const touring = new URLSearchParams(location.search).has('theme-tour');
