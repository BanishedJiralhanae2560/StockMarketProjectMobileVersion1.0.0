import { createStackNavigator } from '@react-navigation/stack';
import React, { Component } from 'react';
import HomeScreen from './screens/Home';
import LoginScreen from './screens/Login';
import RegisterScreen from "./screens/Register";
const Stack = createStackNavigator();

export default class App extends Component {
  render() {
    return (

        <Stack.Navigator initialRouteName="Login">
          <Stack.Screen name="Login" component={LoginScreen} />
      
                    <Stack.Screen name="Register" component={RegisterScreen} />
    <Stack.Screen name="Home" component={HomeScreen} />
        </Stack.Navigator>

    );
  }
}
